'use client';

import { useState } from 'react';
import {
  Search,
  Upload,
  FileText,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  X,
} from 'lucide-react';
import {
  ROLE_META,
  TIER_LABELS,
  SITE_LABELS,
  type DataTier,
  type DocumentCategory,
  type DocumentRecord,
  type SiteId,
  type UserSession,
} from '@/lib/types';

interface SearchCitation {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  category: string;
  tier: DataTier;
  sectionRef: string;
  content: string;
  score: number;
}

interface Props {
  user: UserSession;
  initialDocuments: DocumentRecord[];
}

export function KnowledgeVaultClient({ user, initialDocuments }: Props) {
  const [documents, setDocuments] = useState<DocumentRecord[]>(initialDocuments);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchHits, setSearchHits] = useState<SearchCitation[]>([]);
  const [accessDeniedMsg, setAccessDeniedMsg] = useState<string | null>(null);
  const [searchMeta, setSearchMeta] = useState<string | null>(null);

  // Upload modal state
  const [showUpload, setShowUpload] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('SOP');
  const [tier, setTier] = useState<DataTier>('L1_PUBLIC');
  const [siteScope, setSiteScope] = useState<SiteId>('ALL');
  const [content, setContent] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const canUpload = ROLE_META[user.role].canUploadDocs;

  async function runSearch(customQuery?: string) {
    const q = (customQuery ?? query).trim();
    if (!q) return;
    if (customQuery) setQuery(customQuery);
    setSearching(true);
    setAccessDeniedMsg(null);
    setSearchHits([]);
    setSearchMeta(null);

    try {
      const res = await fetch('/api/tools/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toolName: 'search_enterprise_docs',
          args: { query: q },
        }),
      });
      const data = await res.json();
      if (data.status === 'access_denied') {
        setAccessDeniedMsg(
          data.visualPayload?.data?.message ||
            data.resultForModel?.reason ||
            'Access denied by server-side RBAC.'
        );
      } else if (data.visualPayload?.type === 'citations') {
        const hits = (data.visualPayload.data.hits || []) as SearchCitation[];
        setSearchHits(hits);
        setSearchMeta(
          `${hits.length} cited excerpt(s) · ${
            data.visualPayload.data.usedVectorSearch
              ? 'Hybrid Gemini Vector + FTS5'
              : 'SQLite FTS5 + Lexical (set GEMINI_API_KEY for vectors)'
          }`
        );
      }
    } finally {
      setSearching(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setUploading(true);
    setUploadStatus(null);
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, category, tier, siteScope, content }),
      });
      const body = await res.json();
      if (!res.ok) {
        setUploadStatus(`Error: ${body.error || 'Upload failed'}`);
      } else {
        setUploadStatus(
          `Indexed ${body.documentId} (${body.chunksIndexed} chunk(s), ${
            body.embeddedWithGemini ? 'embedded with gemini-embedding-001' : 'indexed in FTS5'
          }).`
        );
        // Refresh list
        const listRes = await fetch('/api/documents');
        const listData = await listRes.json();
        setDocuments(listData.documents || []);
        setTitle('');
        setContent('');
        setTimeout(() => setShowUpload(false), 1200);
      }
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#0F1E3D]">
            Enterprise Knowledge Vault
          </h1>
          <p className="text-sm text-slate-600">
            Hybrid Vector + FTS5 policy store strictly filtered by your active
            RBAC tiers ({user.allowedTiers.map((t) => t.slice(0, 2)).join(', ')}).
          </p>
        </div>

        {canUpload ? (
          <button
            type="button"
            onClick={() => {
              setUploadStatus(null);
              setShowUpload(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1A73E8] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
          >
            <Upload className="h-4 w-4" />
            Ingest Policy / SLA Document
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600">
            <ShieldCheck className="h-4 w-4 text-slate-500" />
            Read-Only Vault (Upload requires Procurement or Admin role)
          </span>
        )}
      </div>

      {/* Live Hybrid RAG + RBAC Search Tester */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-bold text-[#0F1E3D]">
            <Sparkles className="h-4 w-4 text-[#1A73E8]" />
            Test Grounded Hybrid Search & RBAC Filtering
          </h2>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => runSearch('ColdTrans penalty Clause 7.4 excursion')}
              className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#1A73E8] hover:bg-blue-100"
            >
              Try: ColdTrans Clause 7.4
            </button>
            <button
              type="button"
              onClick={() => runSearch('Quarantine backup reefer SOP 8°C')}
              className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-[#1A73E8] hover:bg-blue-100"
            >
              Try: Cold-Chain SOP
            </button>
            <button
              type="button"
              onClick={() => runSearch('Mumbai Port Depot gross operating margin Q4')}
              className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
            >
              RBAC Test: L4 Mumbai Margin Memo
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSearch();
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask across SOPs, Vendor SLAs, or Compliance Manuals..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#1A73E8] focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="rounded-xl bg-[#0F1E3D] px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
          >
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>

        {accessDeniedMsg && (
          <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <div className="font-bold uppercase tracking-wider text-red-800">
                RBAC Access Denied (Logged to audit_logs)
              </div>
              <p className="mt-1">{accessDeniedMsg}</p>
            </div>
          </div>
        )}

        {searchMeta && (
          <div className="mt-4 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
            {searchMeta}
          </div>
        )}

        {searchHits.length > 0 && (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {searchHits.map((hit) => (
              <div
                key={hit.chunkId}
                className="rounded-xl border border-blue-200 bg-blue-50/40 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-[#1A73E8]">
                    {hit.documentId} · {hit.sectionRef}
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200">
                    {TIER_LABELS[hit.tier]}
                  </span>
                </div>
                <div className="mt-1 font-semibold text-slate-900">
                  {hit.documentTitle}
                </div>
                <p className="mt-1.5 leading-relaxed text-slate-700">
                  &ldquo;{hit.content}&rdquo;
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Document Inventory Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="text-sm font-bold text-[#0F1E3D]">
            Indexed Documents Accessible to {ROLE_META[user.role].label} ({documents.length})
          </h2>
        </div>
        <div className="divide-y divide-slate-100">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col justify-between gap-2 px-5 py-3.5 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#1A73E8]" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    <span className="mr-2 font-mono text-xs text-[#1A73E8]">
                      {doc.id}
                    </span>
                    {doc.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500">
                    Category: {doc.category} · Scope: {SITE_LABELS[doc.siteScope]} ·{' '}
                    {doc.chunkCount ?? 0} indexed chunk(s)
                  </div>
                </div>
              </div>
              <span className="self-start rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 sm:self-center">
                {TIER_LABELS[doc.tier]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0F1E3D]">
                Ingest Enterprise Policy / SLA Document
              </h3>
              <button
                type="button"
                onClick={() => setShowUpload(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Document Title
                </label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., BlueWave Reefer Backup SLA Addendum 2026"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  >
                    <option value="SOP">SOP</option>
                    <option value="VENDOR_SLA">VENDOR_SLA</option>
                    <option value="COMPLIANCE">COMPLIANCE</option>
                    <option value="EXEC_MEMO">EXEC_MEMO</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    RBAC Tier
                  </label>
                  <select
                    value={tier}
                    onChange={(e) => setTier(e.target.value as DataTier)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  >
                    <option value="L1_PUBLIC">L1_PUBLIC</option>
                    <option value="L2_SITE_OPS">L2_SITE_OPS</option>
                    <option value="L3_CONTRACT_SLA">L3_CONTRACT_SLA</option>
                    <option value="L4_EXECUTIVE">L4_EXECUTIVE</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Site Scope
                  </label>
                  <select
                    value={siteScope}
                    onChange={(e) => setSiteScope(e.target.value as SiteId)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  >
                    <option value="ALL">ALL Hubs</option>
                    <option value="PUNE_HUB">PUNE_HUB</option>
                    <option value="BLR_HUB">BLR_HUB</option>
                    <option value="MUM_HUB">MUM_HUB</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Policy / Contract Text (chunks & embeds immediately on save)
                </label>
                <textarea
                  required
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Paste clauses, thresholds, or SOP procedures..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              {uploadStatus && (
                <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  {uploadStatus}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUpload(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="rounded-lg bg-[#1A73E8] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {uploading ? 'Indexing...' : 'Index & Publish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
