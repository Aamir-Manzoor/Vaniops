import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { getDb, logAudit } from './db';
import type { DataTier, DocumentCategory, SiteId, UserSession } from './types';

let _ai: GoogleGenAI | null = null;

function getGenAIClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'your_gemini_api_key_here') return null;
  if (!_ai) {
    _ai = new GoogleGenAI({ apiKey: key });
  }
  return _ai;
}

export async function embedText(text: string): Promise<number[] | null> {
  const ai = getGenAIClient();
  if (!ai) return null;
  try {
    const res = await ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: text,
    });
    const values = res.embeddings?.[0]?.values;
    return values ? Array.from(values) : null;
  } catch (err) {
    console.warn('Gemini embedding fallback to FTS5:', err);
    return null;
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function sanitizeFtsQuery(raw: string): string {
  // Keep alphanumeric words >= 2 chars, join with OR for broad recall
  const tokens = raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['the', 'and', 'for', 'what', 'why', 'how', 'with', 'from', 'that', 'this'].includes(w));
  if (tokens.length === 0) return '';
  return tokens.map((t) => `"${t}"*`).join(' OR ');
}

export interface SearchHit {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  category: DocumentCategory;
  tier: DataTier;
  sectionRef: string;
  content: string;
  score: number;
}

export interface HybridSearchResult {
  hits: SearchHit[];
  accessDeniedDetected: boolean;
  blockedTiers: DataTier[];
  usedVectorSearch: boolean;
}

export async function hybridSearchDocs(params: {
  user: UserSession;
  query: string;
  category?: DocumentCategory;
  limit?: number;
}): Promise<HybridSearchResult> {
  const { user, query, category, limit = 4 } = params;
  const db = getDb();

  // 1. Fetch all RBAC-authorized chunks strictly filtered at SQL layer
  const tierPlaceholders = user.allowedTiers.map(() => '?').join(', ');
  const sqlParams: unknown[] = [...user.allowedTiers];
  let sql = `
    SELECT c.id, c.document_id, c.section_ref, c.content, c.embedding_json,
           d.title as doc_title, d.category as doc_category, d.tier as doc_tier, d.site_scope as doc_site_scope
    FROM document_chunks c
    INNER JOIN documents d ON c.document_id = d.id
    WHERE d.tier IN (${tierPlaceholders})
  `;

  if (user.role === 'SITE_MANAGER') {
    sql += ` AND (d.site_scope = 'ALL' OR d.site_scope = ?)`;
    sqlParams.push(user.siteId);
  }
  if (category) {
    sql += ` AND d.category = ?`;
    sqlParams.push(category);
  }

  const authorizedChunks = db.prepare(sql).all(...sqlParams) as Array<{
    id: string;
    document_id: string;
    section_ref: string;
    content: string;
    embedding_json: string | null;
    doc_title: string;
    doc_category: DocumentCategory;
    doc_tier: DataTier;
    doc_site_scope: SiteId;
  }>;

  // 2. Compute FTS5 keyword scores (only over authorized chunk IDs)
  const ftsQuery = sanitizeFtsQuery(query);
  const ftsScoreMap = new Map<string, number>();
  if (ftsQuery) {
    try {
      const ftsRows = db
        .prepare(
          `SELECT chunk_id, bm25(document_chunks_fts) as rank
           FROM document_chunks_fts
           WHERE document_chunks_fts MATCH ?
           LIMIT 30`
        )
        .all(ftsQuery) as Array<{ chunk_id: string; rank: number }>;
      for (const r of ftsRows) {
        // bm25 is negative (more negative = better match)
        ftsScoreMap.set(r.chunk_id, Math.min(1, 1 / (1 + Math.abs(r.rank))));
      }
    } catch {
      // ignore FTS syntax edge cases
    }
  }

  // 3. Optional Vector Cosine Similarity via gemini-embedding-001
  const queryVec = await embedText(query);
  let usedVectorSearch = false;

  const queryTerms = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const scored: SearchHit[] = authorizedChunks.map((c) => {
    let vecScore = 0;
    if (queryVec && c.embedding_json) {
      try {
        const chunkVec = JSON.parse(c.embedding_json) as number[];
        vecScore = Math.max(0, cosineSimilarity(queryVec, chunkVec));
        usedVectorSearch = true;
      } catch {
        vecScore = 0;
      }
    }

    const ftsScore = ftsScoreMap.get(c.id) ?? 0;

    // Lightweight lexical overlap bonus (great for Hinglish queries containing English nouns)
    const haystack = `${c.doc_title} ${c.section_ref} ${c.content}`.toLowerCase();
    let overlapHits = 0;
    for (const term of queryTerms) {
      if (haystack.includes(term)) overlapHits++;
    }
    const lexScore = queryTerms.length > 0 ? overlapHits / queryTerms.length : 0;

    const combinedScore = usedVectorSearch
      ? vecScore * 0.55 + ftsScore * 0.30 + lexScore * 0.15
      : ftsScore * 0.60 + lexScore * 0.40;

    return {
      chunkId: c.id,
      documentId: c.document_id,
      documentTitle: c.doc_title,
      category: c.doc_category,
      tier: c.doc_tier,
      sectionRef: c.section_ref,
      content: c.content,
      score: Number(combinedScore.toFixed(4)),
    };
  });

  const hits = scored
    .filter((h) => h.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  // 4. Detect if the query targets a RESTRICTED tier document (without returning its content!)
  let accessDeniedDetected = false;
  const blockedTiers = new Set<DataTier>();

  if (ftsQuery) {
    try {
      const restrictedRows = db
        .prepare(
          `SELECT d.id, d.tier, bm25(document_chunks_fts) as rank
           FROM document_chunks_fts f
           INNER JOIN documents d ON f.document_id = d.id
           WHERE document_chunks_fts MATCH ?
             AND d.tier NOT IN (${tierPlaceholders})
           ORDER BY rank ASC
           LIMIT 3`
        )
        .all(ftsQuery, ...user.allowedTiers) as Array<{ id: string; tier: DataTier; rank: number }>;

      if (restrictedRows.length > 0) {
        const asksConfidential = /\b(margin|profit|renegotiation|board|executive|confidential|q4)\b/i.test(query);

        if (hits.length === 0 || asksConfidential) {
          accessDeniedDetected = true;
          for (const r of restrictedRows) {
            blockedTiers.add(r.tier);
            logAudit({
              eventType: 'ACCESS_DENIED',
              userId: user.id,
              userRole: user.role,
              resource: r.id,
              details: {
                reason: `Role ${user.role} lacks ${r.tier} clearance`,
                query,
              },
            });
          }
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    hits,
    accessDeniedDetected,
    blockedTiers: Array.from(blockedTiers),
    usedVectorSearch,
  };
}

export function chunkDocumentText(rawText: string, maxChars = 550): Array<{ sectionRef: string; content: string }> {
  const paragraphs = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: Array<{ sectionRef: string; content: string }> = [];
  let buffer = '';
  let sectionIdx = 1;

  for (const para of paragraphs) {
    if ((buffer + '\n\n' + para).length > maxChars && buffer.length > 0) {
      chunks.push({ sectionRef: `Section ${sectionIdx}`, content: buffer.trim() });
      sectionIdx++;
      buffer = para;
    } else {
      buffer = buffer ? `${buffer}\n\n${para}` : para;
    }
  }
  if (buffer.trim()) {
    chunks.push({ sectionRef: `Section ${sectionIdx}`, content: buffer.trim() });
  }
  return chunks.length > 0 ? chunks : [{ sectionRef: 'Section 1', content: rawText.trim() }];
}

export async function ingestDocument(params: {
  title: string;
  category: DocumentCategory;
  tier: DataTier;
  siteScope: SiteId;
  content: string;
  uploadedBy: UserSession;
}): Promise<{ documentId: string; chunksIndexed: number; embeddedWithGemini: boolean }> {
  const db = getDb();
  const documentId = `DOC-${params.category.slice(0, 3)}-${crypto.randomInt(100, 999)}`;

  db.prepare(
    `INSERT INTO documents (id, title, category, tier, site_scope, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    documentId,
    params.title,
    params.category,
    params.tier,
    params.siteScope,
    params.uploadedBy.id
  );

  const chunks = chunkDocumentText(params.content);
  const insertChunk = db.prepare(
    `INSERT INTO document_chunks (id, document_id, section_ref, content, embedding_json)
     VALUES (?, ?, ?, ?, ?)`
  );
  const insertFts = db.prepare(
    `INSERT INTO document_chunks_fts (chunk_id, document_id, section_ref, content)
     VALUES (?, ?, ?, ?)`
  );

  let embeddedWithGemini = false;
  for (let i = 0; i < chunks.length; i++) {
    const chunkId = `CHK-${documentId}-${i + 1}`;
    const vec = await embedText(`${params.title} ${chunks[i].sectionRef}: ${chunks[i].content}`);
    if (vec) embeddedWithGemini = true;
    insertChunk.run(
      chunkId,
      documentId,
      chunks[i].sectionRef,
      chunks[i].content,
      vec ? JSON.stringify(vec) : null
    );
    insertFts.run(chunkId, documentId, chunks[i].sectionRef, chunks[i].content);
  }

  logAudit({
    eventType: 'DOC_UPLOADED',
    userId: params.uploadedBy.id,
    userRole: params.uploadedBy.role,
    resource: documentId,
    details: {
      title: params.title,
      tier: params.tier,
      siteScope: params.siteScope,
      chunksIndexed: chunks.length,
      embeddedWithGemini,
    },
  });

  return { documentId, chunksIndexed: chunks.length, embeddedWithGemini };
}
