# Business Requirements Document (BRD) — VaniOps
**Voice-Powered Enterprise Operations Knowledge & Decision Agent**

| Field | Value |
| --- | --- |
| **Document ID** | `BRD-VANIOPS-001` |
| **Version** | `1.0.0` (Baseline — GATE-01 Ready) |
| **Date** | November 28, 2026 |
| **Hackathon Track** | Build with Gemini (Hack2skill × Google Cloud India) — **Track 1: Voice-Powered Enterprise Knowledge & Decision Agent** |
| **Target Milestones** | Idea Submission: **Dec 3, 2026** · Working Prototype Freeze: **Dec 6, 2026** · Finale: **Dec 19, 2026** |
| **Downstream Chain of Custody** | `BRD-VANIOPS-001` → [`02-TRD-VaniOps.md`](./02-TRD-VaniOps.md) → Prototype Implementation & Eval Suite |

---

## 1. Executive Summary

### 1.1 Business Problem Statement
Mid-to-large **Multi-Site Supply Chain, Logistics, and Warehouse Operations** enterprises lose millions annually not from a lack of data, but from **decision latency on the operational floor**. Critical knowledge is trapped across three disconnected silos:
1. Unstructured **Standard Operating Procedures (SOPs)**, cold-chain compliance manuals, and safety protocols (PDFs/SharePoint).
2. Legal **Vendor Service Level Agreements (SLAs)** and penalty clauses (Contracts/Drive).
3. Live **Operational KPIs** (warehouse fill-rates, cold-chain temperature excursions, dispatch delays, inventory stockouts) locked inside BI dashboards and ERP tables.

During active disruptions—such as a cold-chain temperature excursion at a regional hub or a carrier SLA breach—operations leaders and floor supervisors are **hands-busy, eyes-busy, and frequently multilingual (English + Hindi/Hinglish/regional languages)**. Stopping floor operations to manually open BI portals, run SQL filters, and read 80-page vendor contracts causes **15–45 minutes of decision lag per incident**, resulting in spoiled inventory, missed SLA penalty recoveries, and unlogged verbal decisions with zero audit trail.

### 1.2 Proposed Business Solution
**VaniOps** is a role-governed, **Voice-Powered Enterprise Knowledge & Decision Agent** powered by the **Google Gemini 3.8 Live API**. Authorized enterprise users speak naturally in English or Hindi/Hinglish to:
* **Query live operational KPIs and unstructured enterprise documents simultaneously** via low-latency bidirectional voice.
* **Receive zero-hallucination, citation-backed spoken and visual briefings** where every factual claim links to an exact document section/page or database record.
* **Enforce strict Role-Based Access Control (RBAC)** so floor managers, procurement analysts, and VPs only access data tiers permitted by their organizational role.
* **Capture structured, auditable Decision Briefs** mid-conversation (capturing root cause, evidence citations, chosen action, financial impact, and approver) in one voice command.

### 1.3 Why This Vertical Needs Voice AI Most
| Evaluation Criterion | Multi-Site Supply Chain & Warehouse Ops | Generic Desk-Worker Chatbots |
| --- | --- | --- |
| **Hands-Free Necessity** | Floor managers & hub heads walk floors, inspect bays, and manage dispatches—typing is a real bottleneck. | Desk workers already have dual monitors and keyboards. |
| **Multilingual Reality** | Corporate SOPs/SLAs are in English; Indian hub supervisors operate in Hinglish/Hindi/regional languages. | Mostly English-only workflows. |
| **Quantifiable Financial Impact** | Cold-chain spoilage, demurrage, and unrecovered vendor SLA penalties have immediate ₹/\$ dollar values. | Soft "productivity" estimates that are hard to prove. |
| **Demo Reliability** | 100% self-contained with rich enterprise SOPs, Vendor SLAs, and KPI tables—zero fragile third-party OAuth dependencies. | Often breaks on external SaaS auth during live demos. |

---

## 2. Business Objectives (Strategy First)

Every downstream technical requirement and prototype feature traces directly to one of the four measurable objectives below.

| Objective ID | Business Objective | Executive Owner | Current Baseline (As-Is) | Target State (To-Be) | Measurement Method |
| --- | --- | --- | --- | --- | --- |
| **BO-01** | **Compress Operational Incident Decision Time** | VP of Operations | 28 min avg to cross-reference ERP KPIs + SOP + Vendor SLA | **≤ 3 minutes** end-to-end via voice query + live visual canvas | Timestamp delta from session start to Decision Brief creation |
| **BO-02** | **Eliminate Uncited / Hallucinated Policy Guidance** | Head of Compliance & Quality | ~18% verbal/ad-hoc SOP misinterpretation on shift handovers | **≥ 95% Citation Grounding Accuracy**; 0% uncited numeric claims | Automated 25-query eval benchmark + inline citation verification |
| **BO-03** | **Increase Vendor SLA Penalty Recovery & Compliance** | Procurement & Finance Lead | Only ~35% of minor/moderate carrier SLA breaches claimed due to manual contract lookup | **≥ 85% breach identification** with exact contract clause cited at incident time | Count of Decision Briefs linking KPI breach to exact SLA clause |
| **BO-04** | **Enforce Zero-Leakage Role-Based Governance** | Chief Information Security Officer (CISO) | Shared PDF folders & over-provisioned BI exports | **100% RBAC enforcement** across both RAG document retrieval and SQL KPI tools | Automated cross-role negative access test suite (0 unauthorized leaks) |

---

## 3. Operational Workflow: As-Is vs. To-Be

```mermaid
flowchart LR
    subgraph ASIS["As-Is Workflow (28–45 min, High Friction)"]
        A1["Hub Alert: Cold-Chain Dip"] --> A2["Manager walks to office PC"]
        A2 --> A3["Logs into ERP / BI Portal"]
        A3 --> A4["Downloads 80-page Vendor SLA PDF"]
        A4 --> A5["Calls Procurement for clause check"]
        A5 --> A6["Verbal decision (No Audit Trail)"]
    end

    subgraph TOBE["To-Be Workflow with VaniOps (< 3 min, Audited)"]
        B1["Hub Alert: Cold-Chain Dip"] --> B2["Manager speaks in English/Hinglish"]
        B2 --> B3["Gemini 3.8 Live + Async RBAC Tools"]
        B3 --> B4["Spoken Answer + Live KPI Chart + Exact PDF Citation"]
        B4 --> B5["Voice Command: Log Decision Brief"]
        B5 --> B6["Auditable Decision Record & Escalation"]
    end
```

---

## 4. Stakeholders & High-Level Target Users

### 4.1 Stakeholder RACI Matrix
| Stakeholder Group | Role in Initiative | RACI | Primary Value Metric |
| --- | --- | --- | --- |
| **VP of Operations (Executive Sponsor)** | Approves cross-hub decisions, reviews financial impact & executive summaries | **A** (Accountable) | Cost avoidance, SLA compliance %, regional visibility |
| **Site / Warehouse Operations Manager** | Primary floor user; queries hub KPIs, cold-chain SOPs, and logs shift decisions | **R** (Responsible) | Time-to-decision (< 3 min), hands-free Hinglish/English usability |
| **Procurement & Compliance Analyst** | Maintains vendor SLA contracts, SOP versions, and verifies penalty claims | **C** (Consulted) | SLA recovery rate, exact contract clause citation accuracy |
| **IT / Security Administrator** | Manages user roles, document classification tiers, and audit logs | **R / I** | 100% RBAC compliance, immutable audit trail, GCP spend control |

### 4.2 Target User Segments (High-Level)
1. **Executive Decision Makers (`VP_OPERATIONS`)** — Multi-site visibility across all hubs (Pune, Bengaluru, Mumbai), full access to financial margins, vendor penalties, and executive briefs.
2. **Frontline Site Leaders (`SITE_MANAGER`)** — Scoped to their assigned hub's KPIs and operational SOPs; **restricted** from viewing other hubs' financial margins or executive-only board decks.
3. **Compliance & Vendor Analysts (`PROCUREMENT_COMPLIANCE`)** — Deep access to Vendor SLAs, compliance SOPs, and breach histories; read-only on operational dispatch actions.
4. **Platform Governance Admins (`SYSTEM_ADMIN`)** — Document ingestion, RBAC tier tagging, role simulation, and audit log review.

---

## 5. Quantitative ROI & Cost-Benefit Feasibility (GATE-01)

### 5.1 Mid-Size Enterprise Impact Model (3 Regional Hubs, 120 Incidents/Month)
| Financial Driver | Conservative Assumption | Monthly Impact (INR) | Annual Impact (INR) |
| --- | --- | --- | --- |
| **Manager Time Saved** | 120 incidents × 25 min saved = 50 hrs/mo @ ₹1,200/hr | ₹60,000 | ₹7,20,000 |
| **Cold-Chain Spoilage Prevention** | Prevent 2 minor excursions/mo @ ₹1,50,000 avg loss | ₹3,00,000 | ₹36,00,000 |
| **Vendor SLA Penalty Recovery** | Recover 6 missed breaches/mo @ ₹35,000 avg penalty | ₹2,10,000 | ₹25,20,000 |
| **Total Gross Benefit** | | **₹5,70,000 / mo** | **₹68,40,000 / yr** |

### 5.2 Operating Cost & Hackathon Budget Feasibility
| Cost Component | Production Estimate (Monthly) | Hackathon Prototype (Dec 6) |
| --- | --- | --- |
| **Gemini 3.8 Live API Audio + Tool Calls** | ~1,500 voice mins/mo ≈ \$45 (₹3,800) | < \$15 (covered by \$100 GCP credits) |
| **Cloud Run + Cloud SQL / SQLite + Storage** | ~\$65/mo (₹5,500) | \$0–\$10 (Free Tier / GCP credits) |
| **Total Infrastructure Cost** | **~₹9,300 / mo (₹1.12L / yr)** | **< \$25 total** |

* **Projected Net Annual Benefit:** ₹67.28 Lakhs / year
* **First-Year ROI:** > 50× operational infrastructure cost
* **Payback Period:** < 3 weeks post-deployment

---

## 6. Project Scope Boundaries

### 6.1 In-Scope — Hackathon MVP (Target: December 6, 2026)
* **S-01:** Real-time bidirectional voice agent using **Gemini 3.8 Live** (`gemini-3.8-live`) with an optional **Deep Reasoning toggle** (`gemini-3.8-live-extended-thinking`) for complex multi-document synthesis.
* **S-02:** Native **English + Hindi/Hinglish** voice comprehension and spoken response with live input/output transcript streaming and barge-in interruption handling.
* **S-03:** **Role-Based Access Control (RBAC)** with 4 distinct personas (`VP_OPERATIONS`, `SITE_MANAGER`, `PROCUREMENT_COMPLIANCE`, `SYSTEM_ADMIN`) and 4 document sensitivity tiers (`L1`–`L4`), including an instant **Demo Role Switcher** (for judges to test RBAC enforcement live).
* **S-04:** **Grounded Dual-Source Knowledge Engine** combining unstructured document RAG (SOPs, Vendor SLAs, Compliance Manuals) + structured SQL KPI queries (Warehouse SLA, Cold-Chain Temps, Inventory, Carrier Delays).
* **S-05:** **Synchronized Visual Decision Canvas** that dynamically renders KPI trend charts, cited document excerpt cards (document title + section/page), and active tool-call status while the agent speaks.
* **S-06:** **Voice-Triggered Auditable Decision Briefs** persisted to the database with timestamp, user role, spoken summary, cited evidence IDs, financial impact, and status (`DRAFT` / `APPROVED` / `ESCALATED`).
* **S-07:** **Document Ingestion & Governance UI** allowing Admins/Analysts to upload new `.md`/`.txt`/`.pdf` policies, assign RBAC classification tiers, and immediately query them by voice.

### 6.2 Phase 2 — Post-Hackathon Roadmap
* Live connectors to SAP S/4HANA, Oracle NetSuite, and BigQuery Enterprise.
* Enterprise SSO (Google Workspace / Okta OIDC) and telephony/SIP dial-in for warehouse walkie-talkies.
* Automated Slack/WhatsApp/Email dispatch of escalated Decision Briefs.

### 6.3 Explicit Non-Goals (Out of Scope for MVP)
* **NG-01:** Direct write-backs to external third-party ERP/WMS systems (protects demo reliability and avoids Track 2 scope creep).
* **NG-02:** Native iOS/Android mobile apps (responsive web PWA with browser mic is sufficient for MVP).
* **NG-03:** Custom fine-tuning of foundation models (grounding + RAG + tool calling achieves higher accuracy and instant policy updates).

---

## 7. Business Rules & Governance Constraints

| Rule ID | Category | Business Rule Statement |
| --- | --- | --- |
| **BR-01** | **RBAC Enforcement** | Every RAG vector/text search and every SQL KPI query MUST filter results server-side using the authenticated user's `role` and `assigned_site_id` BEFORE passing context to Gemini. The LLM must never receive unauthorized rows or chunks. |
| **BR-02** | **Citation Mandate** | Every policy, SLA clause, or numeric KPI spoken by the agent MUST include an explicit source citation (`doc_id`, section/page, or KPI table timestamp) rendered on the Decision Canvas. |
| **BR-03** | **Graceful Denial** | If a user asks about data outside their RBAC tier (e.g., a Pune Site Manager asking for Mumbai hub margins), the agent must politely state the access restriction without confirming or leaking sensitive values, and log an `ACCESS_DENIED` audit event. |
| **BR-04** | **Human-in-the-Loop Decisions** | The agent may draft and log a `Decision Brief` on voice command, but high-impact actions (> ₹1,00,000 financial exposure) default to status `PENDING_APPROVAL` requiring `VP_OPERATIONS` sign-off. |
| **BR-05** | **Immutable Audit Trail** | Every voice session, tool invocation, RBAC denial, and Decision Brief mutation must write an append-only row to `audit_logs`. |
| **BR-06** | **Security Boundary** | The Gemini API key must NEVER be exposed to the browser; all client Live API WebSocket sessions must authenticate using short-lived server-issued **Ephemeral Tokens**. |

---

## 8. Risk Register & Mitigation

| Risk ID | Risk Description | Likelihood | Impact | Mitigation Strategy |
| --- | --- | --- | --- | --- |
| **RK-01** | Mic echo / self-interruption during live stage demo | High | High | Support headphones + Push-to-Talk / Hybrid VAD toggle (`audio_stream_end`) + visual barge-in indicator. |
| **RK-02** | High latency during multi-document + KPI tool calls | Medium | High | Use `gemini-3.8-live` async `NON_BLOCKING` function calling so Gemini speaks natural fillers while tools execute in < 250ms. |
| **RK-03** | Hallucinated numbers or SLA penalty amounts | Medium | Critical | Strict system prompt grounding rules + structured deterministic SQL tool outputs + automated citation verification. |
| **RK-04** | WebSocket timeout (~10 min Live API connection limit) | Low | Medium | Implement Live API session resumption tokens and graceful auto-reconnect UI banner. |
| **RK-05** | Tight 8-day build window (Nov 28 – Dec 6) | High | High | Monolithic Next.js + TypeScript + SQLite/LibSQL stack with pre-seeded enterprise dataset and daily vertical slices. |

---

## 9. Requirements Traceability Matrix (BRD → TRD)

| Business Objective | Business Rules | Downstream TRD Modules (`02-TRD-VaniOps.md`) | Verification Method |
| --- | --- | --- | --- |
| **BO-01** (< 3 min Decision Time) | BR-02, BR-06 | Live Voice Studio (`/workspace`), Gemini 3.8 Live Pipeline, Async Tools | End-to-end latency test (P95 TTFA < 1.2s) |
| **BO-02** (≥ 95% Citation Grounding) | BR-02 | Hybrid Knowledge Engine (`search_enterprise_docs`, `query_ops_kpis`), Citation Panel | 25-query ground-truth benchmark |
| **BO-03** (≥ 85% SLA Breach Detection) | BR-02, BR-04 | `check_vendor_sla_penalty` tool, Decision Brief Log (`/decisions`) | Seeded breach scenario E2E tests |
| **BO-04** (100% RBAC Governance) | BR-01, BR-03, BR-05 | RBAC Middleware, Role/Route Matrix, Audit Log (`/admin/access`) | Cross-role negative access test suite |
