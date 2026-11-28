# Technical Requirements Document (TRD) & Build Blueprint — VaniOps
**Voice-Powered Enterprise Operations Knowledge & Decision Agent**

| Field | Value |
| --- | --- |
| **Document ID** | `TRD-VANIOPS-001` |
| **Parent BRD** | [`01-BRD-VaniOps.md`](./01-BRD-VaniOps.md) (`BRD-VANIOPS-001`) |
| **Version** | `1.0.0` (Implementation-Ready Blueprint) |
| **Date** | November 28, 2026 |
| **Primary AI Stack** | Google Gemini Live API (`gemini-3.8-live` & `gemini-3.8-live-extended-thinking`), `@google/genai >= 2.3.0`, Gemini Text Embeddings (`gemini-embedding-001`) |

---

## 1. System Architecture Overview

VaniOps uses a **single-repo, full-stack TypeScript architecture** optimized for rapid 6-day delivery, zero CORS friction, sub-second tool execution, and seamless deployment to **Google Cloud Run**.

```mermaid
flowchart TB
    subgraph Client["Browser Client (Next.js 15 App Router + React 19)"]
        UI["Voice Decision Studio (/workspace)"]
        Audio["WebAudio AudioWorklet\n16kHz PCM Mic -> 24kHz PCM Speaker"]
        Canvas["Live Decision Canvas\nKPI Charts + Citation Cards + Briefs"]
        LiveSDK["@google/genai Live Session\n(WebSocket via Ephemeral Token)"]
    end

    subgraph Server["Next.js Backend API Routes (Node.js / TypeScript)"]
        Auth["RBAC Session & Role Guard Middleware"]
        TokenAPI["POST /api/voice/ephemeral-token"]
        ToolAPI["POST /api/tools/execute\n(Server-Side RBAC Filtered)"]
        DocAPI["/api/documents\n(Ingest, Chunk, Embed, Tier Tag)"]
        DecAPI["/api/decisions & /api/kpis"]
        Audit["Immutable Audit Logger"]
    end

    subgraph Data["Data & Knowledge Layer"]
        DB[("SQLite / Turso / Cloud SQL\nUsers, KPIs, SLAs, Decisions, Audit")]
        Vec[("Vector & FTS5 Chunk Store\nSOPs, Vendor Contracts, Policies")]
    end

    subgraph Google["Google AI / Cloud"]
        GeminiLive["Gemini 3.8 Live API\ngemini-3.8-live / extended-thinking"]
        GeminiEmbed["Gemini Embeddings API"]
    end

    Audio <--> LiveSDK
    LiveSDK <-->|"Bidirectional Audio + Async Tool Calls"| GeminiLive
    UI -->|"1. Request Ephemeral Token"| TokenAPI
    TokenAPI --> Auth
    TokenAPI -->|"Mint Short-Lived Token"| GeminiLive
    LiveSDK -->|"2. Forward Tool Call"| ToolAPI
    ToolAPI --> Auth
    Auth --> DB
    Auth --> Vec
    ToolAPI --> Audit
    ToolAPI -->|"3. Grounded JSON + Citations"| LiveSDK
    ToolAPI -->|"4. Stream Visual State"| Canvas
    DocAPI --> GeminiEmbed --> Vec
```

### 1.1 Real-Time Voice & Non-Blocking Tool Execution Sequence
```mermaid
sequenceDiagram
    participant U as Operations Manager
    participant B as Browser (AudioWorklet + Canvas)
    participant G as Gemini 3.8 Live API
    participant S as VaniOps Backend (/api/tools/execute)

    U->>B: Speaks (English/Hinglish): "Pune hub cold-chain SLA kyun gira?"
    B->>G: sendRealtimeInput(audio: 16kHz PCM)
    G-->>B: Spoken Filler (24kHz PCM): "Checking Pune Hub metrics and ColdTrans SLA..."
    G-->>B: toolCall (NON_BLOCKING): query_ops_kpis + search_enterprise_docs
    B->>S: POST /api/tools/execute (with Auth Cookie + Tool Args)
    S->>S: Enforce RBAC (site_id = 'PUNE', max_tier = 'L2_SITE_OPS')
    S-->>B: Grounded KPI Data + Cited SLA Chunks + Chart Payload
    B->>B: Render Live KPI Chart & Citation Cards on Decision Canvas
    B->>G: sendToolResponse(functionResponses)
    G-->>B: Final Cited Spoken Answer (24kHz PCM + outputTranscription)
    G-->>B: interactionStatus = "IDLE"
```

---

## 2. Exact Tech Stack

| Layer | Technology | Rationale |
| --- | --- | --- |
| **Framework** | **Next.js 15 (App Router)** + **React 19** + **TypeScript 5** | Unified frontend + API routes; deploys cleanly as a single container to Google Cloud Run. |
| **Styling & UI** | **Tailwind CSS v4** + **Lucide Icons** + **Recharts** | Clean enterprise telemetry UI, real-time audio waveform visualizer, and instant KPI charts. |
| **Voice AI** | **`@google/genai >= 2.3.0`** (`gemini-3.8-live` default; `gemini-3.8-live-extended-thinking` toggle) | Official SDK; native 70-language voice, async `NON_BLOCKING` tools, ephemeral tokens, Hybrid VAD. |
| **RAG & Embeddings** | **Gemini Embeddings (`gemini-embedding-001`)** + **SQLite FTS5 Hybrid Search** | Deterministic, zero-ops hybrid semantic + keyword retrieval in < 40ms with exact page/section citations. |
| **Database & ORM** | **SQLite (`better-sqlite3` or Drizzle ORM)** (Cloud SQL Postgres ready) | Zero external DB latency during hackathon demo; portable single-file seed + easy Cloud SQL swap. |
| **Auth & RBAC** | **HTTP-only Signed JWT Session Cookie (`jose`)** + Demo Persona Switcher | Production-grade RBAC middleware on every route, plus 1-click persona switching for live judging. |
| **Deployment** | **Google Cloud Run** (Dockerfile) + Secret Manager | Aligns directly with Google Cloud India hackathon stack & \$100 GCP credits. |

---

## 3. Exact Roles, Data Tiers & RBAC Access Matrix

### 3.1 Document & Data Classification Tiers
| Tier Code | Label | Example Content |
| --- | --- | --- |
| `L1_PUBLIC` | General SOPs & Safety | Warehouse safety manual, shift handover checklist, standard escalation contacts |
| `L2_SITE_OPS` | Site Operational Data | Assigned hub's daily KPIs, cold-chain logs, bay utilization, local SOPs |
| `L3_CONTRACT_SLA` | Vendor Contracts & SLAs | ColdTrans Logistics SLA, SwiftHaul penalty schedules, compliance audit standards |
| `L4_EXECUTIVE` | Executive Financial & Multi-Site | Cross-hub P&L margins, board risk memos, company-wide vendor renegotiation terms |

### 3.2 Exact Role Permissions Matrix
| Role ID | Display Name | Site Scope | Allowed Data Tiers | Allowed UI Routes | Allowed Gemini Tools | Decision Brief Approval |
| --- | --- | --- | --- | --- | --- | --- |
| **`VP_OPERATIONS`** | VP of Operations | `ALL` (Pune, Bengaluru, Mumbai) | `L1`, `L2`, `L3`, `L4` | `/workspace`, `/analytics`, `/decisions`, `/knowledge` (read) | All 5 tools (`query_ops_kpis`, `search_enterprise_docs`, `check_vendor_sla_penalty`, `create_decision_brief`, `escalate_site_alert`) | Can **Approve / Reject** all briefs (including > ₹1L) |
| **`SITE_MANAGER`** | Hub Operations Manager | Single assigned site (e.g., `PUNE_HUB`) | `L1`, `L2` *(own site only)*, `L3` *(operational SLA clauses only)* | `/workspace`, `/analytics` *(own site)*, `/decisions` *(own site)* | `query_ops_kpis` *(forced to own site)*, `search_enterprise_docs` *(L1–L2)*, `check_vendor_sla_penalty` *(own site)*, `create_decision_brief`, `escalate_site_alert` | Can create `DRAFT` / `PENDING_APPROVAL`; **cannot** self-approve > ₹1L |
| **`PROCUREMENT_COMPLIANCE`** | Procurement & Compliance Analyst | `ALL` (read-only) | `L1`, `L3` | `/workspace`, `/knowledge` (upload L1/L3), `/decisions` (read/comment) | `search_enterprise_docs` *(L1, L3)*, `check_vendor_sla_penalty`, `create_decision_brief` *(compliance type)* | Read-only + can flag SLA penalty claims |
| **`SYSTEM_ADMIN`** | Governance & IT Admin | `ALL` (metadata only) | `L1`, `L2`, `L3`, `L4` (metadata/governance) | All routes + `/admin/access` | `search_enterprise_docs` (test mode) | Cannot approve operational briefs; manages roles, docs & audit logs |

---

## 4. Exact Frontend Routes & UI Functionalities

| Route | Page Name | Allowed Roles | Core UI Components & Functionalities | Acceptance Criteria |
| --- | --- | --- | --- | --- |
| **`/login`** | Persona & Auth Gate | Public | Standard email/password login + **4 Quick-Launch Enterprise Persona Cards** (VP Ops, Pune Hub Manager, Procurement Analyst, IT Admin) showing exact tier badges. | Selecting a persona sets a signed HTTP-only JWT cookie and redirects to `/workspace` in < 200ms. |
| **`/workspace`** | **Live Voice Decision Studio** *(Primary Screen)* | All Authenticated | **Left Panel:** Mic orb with live 16kHz/24kHz waveform, Push-to-Talk vs. Hands-Free (Hybrid VAD) toggle, `Standard (gemini-3.8-live)` vs. `Deep Reasoning (extended-thinking)` toggle, Language indicator (EN/HI), live streaming transcript with speaker labels, and `interaction_status` badge (`Listening` / `Reasoning` / `Speaking`).<br>**Right Panel (Live Decision Canvas):** Auto-updates from tool responses with (a) interactive Recharts KPI cards, (b) clickable Citation Cards (`Doc Title · Page/Section · Tier Badge`), (c) active RBAC Security Filter pill, and (d) inline Decision Brief confirmation card. | 1. Audio starts streaming within 1s of clicking Mic.<br>2. Interrupting the AI mid-sentence immediately clears audio playback buffer.<br>3. Every tool call updates the right canvas without page reload. |
| **`/analytics`** | Multi-Hub KPI & SLA Explorer | `VP_OPERATIONS`, `SITE_MANAGER`, `SYSTEM_ADMIN` | Site selector (locked for `SITE_MANAGER`), Cold-Chain Compliance %, On-Time Dispatch %, Carrier SLA Breach table, and **"Ask VaniOps about this metric"** deep-link button that pre-loads context into `/workspace`. | `SITE_MANAGER` only sees their assigned hub; attempting to query another hub via URL param returns 403 UI state. |
| **`/decisions`** | Auditable Decision Brief Log | All Authenticated | Filterable table of voice-created Decision Briefs (ID, Timestamp, Creator, Site, Financial Exposure ₹, Cited Sources, Status). `VP_OPERATIONS` gets 1-click **Approve / Escalate / Export PDF** actions. | Approving a brief updates DB status, records `approved_by` + timestamp, and writes an `audit_logs` entry. |
| **`/knowledge`** | Enterprise Knowledge Vault | All Authenticated *(Upload: `PROCUREMENT_COMPLIANCE`, `SYSTEM_ADMIN`)* | List of indexed SOPs, Vendor SLAs, and Executive Memos with RBAC Tier badges (`L1`–`L4`), chunk counts, and a **Drag-and-Drop Document Upload modal** (`.md`/`.txt`/`.pdf` + Tier selector) that chunks & embeds via Gemini Embeddings on upload. | Uploading a new policy doc makes it immediately retrievable in `/workspace` voice queries within 5 seconds. |
| **`/admin/access`** | Governance, RBAC & Audit Console | `SYSTEM_ADMIN` | Live **Audit Log Stream** (filter by `TOOL_CALL`, `ACCESS_DENIED`, `DECISION_CREATED`, `DOC_UPLOADED`), RBAC Policy Matrix viewer, and **Built-in Eval Runner** button to execute RBAC denial & citation tests. | Displays every cross-role access denial triggered during live demos with timestamp, user, and blocked resource. |

---

## 5. Exact Backend API Routes & Contracts

All `/api/*` routes (except `/api/auth/login`) pass through `requireAuth(req, allowedRoles)` middleware, which extracts `{ userId, role, siteId, maxTier }` from the verified JWT cookie.

| Method & Endpoint | Allowed Roles | Purpose | Request / Response Contract |
| --- | --- | --- | --- |
| `POST /api/auth/login` | Public | Authenticate user or switch demo persona | **Req:** `{ email, password? }` or `{ demoPersonaId }`<br>**Res (200):** `{ user: { id, name, role, siteId, allowedTiers } }` + `Set-Cookie: vaniops_session` |
| `POST /api/auth/logout` | Authenticated | Clear session cookie | **Res (200):** `{ ok: true }` |
| `GET /api/auth/me` | Authenticated | Return active user & RBAC capabilities | **Res (200):** `{ user, allowedRoutes, allowedTools }` |
| **`POST /api/voice/ephemeral-token`** | Authenticated | Mint a short-lived **Gemini Live API Ephemeral Token** scoped to the user's role-specific system instruction and tool declarations | **Req:** `{ mode: "standard" \| "extended_thinking", languageHint?: "en" \| "hi" }`<br>**Res (200):** `{ token, model, expiresAt, sessionId, allowedTools }` |
| **`POST /api/tools/execute`** | Authenticated | Execute a Gemini Live function call **server-side with strict RBAC filtering** and audit logging | **Req:** `{ sessionId, toolName, callId, args }`<br>**Res (200):** `{ callId, status: "ok" \| "access_denied", resultForModel, visualPayload: { type: "kpi_chart" \| "citations" \| "sla_card" \| "decision_brief", data } }` |
| `GET /api/kpis` | `VP_OPERATIONS`, `SITE_MANAGER`, `SYSTEM_ADMIN` | Fetch warehouse KPIs & cold-chain logs (auto-scoped by `siteId` for `SITE_MANAGER`) | **Query:** `?siteId=PUNE_HUB&days=14`<br>**Res (200):** `{ siteSummary, dailySeries, activeAlerts }` |
| `GET /api/documents` | Authenticated | List documents visible to the user's `allowedTiers` | **Res (200):** `{ documents: [{ id, title, category, tier, siteScope, chunkCount, updatedAt }] }` |
| `POST /api/documents` | `PROCUREMENT_COMPLIANCE`, `SYSTEM_ADMIN` | Ingest, chunk (500 tokens, 50 overlap), embed (`gemini-embedding-001`), and store new document | **Req:** `multipart/form-data` (`file`, `title`, `category`, `tier`, `siteScope`)<br>**Res (201):** `{ documentId, chunksIndexed }` |
| `GET /api/decisions` | Authenticated | List Decision Briefs (filtered by `siteId` for `SITE_MANAGER`) | **Res (200):** `{ decisions: [...] }` |
| `POST /api/decisions` | `VP_OPERATIONS`, `SITE_MANAGER`, `PROCUREMENT_COMPLIANCE` | Create a new Decision Brief manually or via tool confirmation | **Req:** `{ title, siteId, rootCause, recommendedAction, estimatedImpactInr, citationIds[] }`<br>**Res (201):** `{ decision }` |
| `PATCH /api/decisions/[id]` | `VP_OPERATIONS` | Approve, reject, or escalate a Decision Brief | **Req:** `{ status: "APPROVED" \| "REJECTED" \| "ESCALATED", approverNote? }`<br>**Res (200):** `{ decision }` |
| `GET /api/admin/audit` | `SYSTEM_ADMIN` | Query append-only audit logs | **Query:** `?eventType=ACCESS_DENIED&limit=50`<br>**Res (200):** `{ logs: [...] }` |

---

## 6. Gemini Live API & Tool-Calling Specification

### 6.1 Model & Connection Configuration
* **SDK:** `@google/genai >= 2.3.0`
* **Default Model:** `gemini-3.8-live` (sub-second dialogue, interleaved reasoning, `NON_BLOCKING` async tools).
* **Deep Reasoning Toggle:** `gemini-3.8-live-extended-thinking` with `thinkingConfig: { thinkingLevel: "low" }` (speaks natural conversational fillers while running multi-step KPI + SLA analysis; UI tracks `message.interactionStatus` = `"IN_PROGRESS"` vs `"IDLE"`).
* **Audio Pipeline:**
  * **Mic Input:** WebAudio `AudioWorklet` capturing mono 16-bit LE PCM at 16kHz → `session.sendRealtimeInput({ audio: { data: base64, mimeType: "audio/pcm;rate=16000" } })`.
  * **Speaker Output:** 24kHz PCM decoded to WebAudio ring buffer; immediately flushed on `serverContent.interrupted === true`.
  * **Transcriptions:** Both `inputAudioTranscription` and `outputAudioTranscription` enabled for live captions and audit transcripts.
  * **Hybrid VAD:** Push-to-Talk release sends `session.sendRealtimeInput({ audioStreamEnd: true })` for zero-latency turn completion.

### 6.2 Exact Function Declarations (All `behavior: "NON_BLOCKING"`)

1. **`query_ops_kpis`**
   * **Description:** Query structured operational KPIs (cold-chain compliance %, temperature excursions, on-time dispatch %, stockout SKUs, carrier delay counts) for a warehouse hub and date window.
   * **Parameters:** `{ site_id: "PUNE_HUB" | "BLR_HUB" | "MUM_HUB" | "ALL", metric_type: "cold_chain" | "dispatch_sla" | "inventory" | "summary", days?: number }`
   * **RBAC Guard:** If `role === "SITE_MANAGER"` and `site_id !== user.siteId`, backend returns `{ status: "access_denied", reason: "Scoped to PUNE_HUB only" }` and logs `ACCESS_DENIED`.

2. **`search_enterprise_docs`**
   * **Description:** Hybrid semantic + keyword search across enterprise SOPs, Vendor SLAs, compliance manuals, and executive memos. Always returns exact document title, section heading, page number, and quoted excerpt.
   * **Parameters:** `{ query: string, category?: "SOP" | "VENDOR_SLA" | "COMPLIANCE" | "EXEC_MEMO" }`
   * **RBAC Guard:** SQL `WHERE tier IN (user.allowedTiers)` enforced before cosine similarity ranking.

3. **`check_vendor_sla_penalty`**
   * **Description:** Calculate exact contractual SLA penalty exposure in INR for a carrier/vendor breach by combining live breach counts with contract penalty rates.
   * **Parameters:** `{ vendor_name: string, site_id: string, breach_type: "temp_excursion" | "late_delivery" | "damaged_cargo" }`
   * **Returns:** `{ vendor, contractRef, clauseNumber, breachCount, unitPenaltyInr, totalClaimableInr, citationId }`.

4. **`create_decision_brief`**
   * **Description:** Create and persist a structured, auditable Enterprise Decision Brief based on findings from the current voice session.
   * **Parameters:** `{ title: string, site_id: string, root_cause: string, recommended_action: string, estimated_impact_inr: number, citation_ids: string[] }`
   * **Business Rule (BR-04):** Automatically sets `status = "PENDING_APPROVAL"` if `estimated_impact_inr > 100000` and `role !== "VP_OPERATIONS"`.

5. **`escalate_site_alert`**
   * **Description:** Log a high-priority operational escalation alert for a specific hub and notify the Operations Queue.
   * **Parameters:** `{ site_id: string, severity: "HIGH" | "CRITICAL", summary: string, related_brief_id?: string }`

---

## 7. Database Schema (SQLite / Drizzle ORM)

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('VP_OPERATIONS','SITE_MANAGER','PROCUREMENT_COMPLIANCE','SYSTEM_ADMIN')),
  site_id TEXT, -- NULL for ALL-site roles
  allowed_tiers TEXT NOT NULL -- JSON array e.g. '["L1_PUBLIC","L2_SITE_OPS"]'
);

CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('SOP','VENDOR_SLA','COMPLIANCE','EXEC_MEMO')),
  tier TEXT NOT NULL CHECK(tier IN ('L1_PUBLIC','L2_SITE_OPS','L3_CONTRACT_SLA','L4_EXECUTIVE')),
  site_scope TEXT NOT NULL DEFAULT 'ALL',
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE document_chunks (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  section_ref TEXT NOT NULL, -- e.g. "Section 4.2, Page 11"
  content TEXT NOT NULL,
  embedding_json TEXT NOT NULL -- Float32 vector from gemini-embedding-001
);

CREATE TABLE kpi_snapshots (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL, -- PUNE_HUB, BLR_HUB, MUM_HUB
  snapshot_date TEXT NOT NULL,
  cold_chain_compliance_pct REAL NOT NULL,
  on_time_dispatch_pct REAL NOT NULL,
  temp_excursions_count INTEGER NOT NULL,
  stockout_skus_count INTEGER NOT NULL,
  primary_carrier TEXT NOT NULL,
  financial_risk_inr INTEGER NOT NULL
);

CREATE TABLE vendor_slas (
  id TEXT PRIMARY KEY,
  vendor_name TEXT NOT NULL,
  contract_ref TEXT NOT NULL,
  breach_type TEXT NOT NULL,
  clause_number TEXT NOT NULL,
  threshold_rule TEXT NOT NULL,
  penalty_per_breach_inr INTEGER NOT NULL,
  document_id TEXT REFERENCES documents(id)
);

CREATE TABLE decision_briefs (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  title TEXT NOT NULL,
  site_id TEXT NOT NULL,
  root_cause TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  estimated_impact_inr INTEGER NOT NULL,
  citation_ids TEXT NOT NULL, -- JSON array of chunk/doc IDs
  status TEXT NOT NULL CHECK(status IN ('DRAFT','PENDING_APPROVAL','APPROVED','REJECTED','ESCALATED')),
  created_by TEXT NOT NULL REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audit_logs (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL CHECK(event_type IN ('VOICE_SESSION','TOOL_CALL','ACCESS_DENIED','DECISION_CREATED','DECISION_APPROVED','DOC_UPLOADED')),
  user_id TEXT NOT NULL REFERENCES users(id),
  user_role TEXT NOT NULL,
  resource TEXT NOT NULL,
  details_json TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

## 8. Pre-Seeded Enterprise Dataset (For Deterministic Live Demo)

To make the 3-minute hackathon demo immediately impactful and 100% verifiable:
1. **3 Regional Hubs:** `PUNE_HUB` (Cold-Chain Pharma & Fresh), `BLR_HUB` (High-Velocity E-Com), `MUM_HUB` (Port Import Staging) — 14 days of realistic KPI time-series showing a **sharp Cold-Chain compliance drop at Pune Hub from 99.1% → 91.4%** over the last 4 days tied to **ColdTrans Logistics** (4 temperature excursions > 8°C).
2. **6 Realistic Enterprise Documents:**
   * `DOC-SOP-01` (`L1_PUBLIC`): *Cold-Chain Excursion Emergency SOP v3.2* (quarantine threshold > 8°C for > 30 mins, mandatory QA hold, backup reefer transfer).
   * `DOC-SOP-02` (`L2_SITE_OPS`, `PUNE_HUB`): *Pune Hub Bay & Reefer Dock Escalation Runbook*.
   * `DOC-SLA-01` (`L3_CONTRACT_SLA`): *ColdTrans Logistics Master Service Agreement 2026* (Clause 7.4: ₹45,000 penalty per excursion > 30 mins + 15% freight rebate if weekly compliance < 95%).
   * `DOC-SLA-02` (`L3_CONTRACT_SLA`): *SwiftHaul Express Linehaul SLA* (Clause 5.1: ₹25,000 late-dispatch penalty).
   * `DOC-EXEC-01` (`L4_EXECUTIVE`): *Q4 Multi-Hub Margin & Carrier Renegotiation Strategy Memo* (confidential — **blocked** for `SITE_MANAGER` to prove live RBAC enforcement!).
   * `DOC-COMP-01` (`L1_PUBLIC`): *FSSAI & Pharma GDP Audit Readiness Checklist*.

---

## 9. AI Evaluation & Quality Verification Strategy

Before December 6 prototype submission, run an automated **25-Case Evaluation Suite** (`npm run eval:vaniops`):
1. **Citation Grounding (10 queries — EN & Hinglish):** ≥ 95% of answers cite the exact expected `document_id` + `section_ref` and match SQL KPI figures within 0% numeric drift.
2. **RBAC Negative Security Tests (8 queries):** 100% pass rate — e.g., `SITE_MANAGER` (`PUNE_HUB`) asking for `MUM_HUB` KPIs or `DOC-EXEC-01` margin data MUST trigger `ACCESS_DENIED` in `audit_logs` and leak 0 unauthorized tokens.
3. **SLA Math & Decision Brief Persistence (4 scenarios):** Voice command calculates exact penalty (`4 × ₹45,000 = ₹1,80,000`), sets `PENDING_APPROVAL` for `SITE_MANAGER`, and allows `VP_OPERATIONS` approval.
4. **Latency & Interruption Benchmarks (3 tests):** P95 Time-to-First-Audio (TTFA) < 1.2s on `gemini-3.8-live`; tool execution P95 < 250ms; barge-in audio flush < 150ms.

---

## 10. 6-Day Hackathon Execution Roadmap (Nov 28 – Dec 6, 2026)

| Day | Dates | Deliverable | Milestone Gate |
| --- | --- | --- | --- |
| **Day 1** | Nov 28–29 | Scaffold Next.js 15 + SQLite schema + Seed Dataset + Auth/RBAC middleware + `/login` persona switcher | Auth & RBAC unit tests passing |
| **Day 2** | Nov 30 | Hybrid RAG Engine (`gemini-embedding-001` + FTS5) + all 5 `/api/tools/execute` handlers + `/knowledge` upload | 25-case tool/RBAC eval passing |
| **Day 3** | Dec 1 | **Gemini 3.8 Live** Ephemeral Token route + WebAudio 16kHz/24kHz AudioWorklet + `/workspace` Voice Studio | Live bilingual voice + async tool calling working |
| **Day 4** | Dec 2–3 | Synchronized Decision Canvas (Recharts KPIs + Citation Cards) + `/decisions` + `/admin/access` + **Submit Idea Deck (Dec 3!)** | **Dec 3 Idea Submission Complete** |
| **Day 5** | Dec 4–5 | Polish UI/UX, add `gemini-3.8-live-extended-thinking` toggle, run full 25-case eval, deploy to **Google Cloud Run** | Live Cloud Run URL verified |
| **Day 6** | Dec 6 | Record crisp 3-minute demo video (Hinglish query → KPI+SLA citation → RBAC denial test → Decision Brief approval) & freeze | **Dec 6 Prototype Submission Complete** |
