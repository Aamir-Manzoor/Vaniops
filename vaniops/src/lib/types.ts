export type Role =
  | 'VP_OPERATIONS'
  | 'SITE_MANAGER'
  | 'PROCUREMENT_COMPLIANCE'
  | 'SYSTEM_ADMIN';

export type DataTier =
  | 'L1_PUBLIC'
  | 'L2_SITE_OPS'
  | 'L3_CONTRACT_SLA'
  | 'L4_EXECUTIVE';

export type SiteId = 'PUNE_HUB' | 'BLR_HUB' | 'MUM_HUB' | 'ALL';

export type DocumentCategory = 'SOP' | 'VENDOR_SLA' | 'COMPLIANCE' | 'EXEC_MEMO';

export type DecisionStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'ESCALATED';

export type AuditEventType =
  | 'VOICE_SESSION'
  | 'TOOL_CALL'
  | 'ACCESS_DENIED'
  | 'DECISION_CREATED'
  | 'DECISION_APPROVED'
  | 'DOC_UPLOADED';

export interface UserSession {
  id: string;
  email: string;
  name: string;
  title: string;
  role: Role;
  siteId: SiteId;
  allowedTiers: DataTier[];
}

export interface DocumentRecord {
  id: string;
  title: string;
  category: DocumentCategory;
  tier: DataTier;
  siteScope: SiteId;
  uploadedBy: string;
  createdAt: string;
  chunkCount?: number;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  documentTitle?: string;
  tier?: DataTier;
  category?: DocumentCategory;
  sectionRef: string;
  content: string;
  embeddingJson: string | null;
}

export interface KpiSnapshot {
  id: string;
  siteId: Exclude<SiteId, 'ALL'>;
  snapshotDate: string;
  coldChainCompliancePct: number;
  onTimeDispatchPct: number;
  tempExcursionsCount: number;
  stockoutSkusCount: number;
  primaryCarrier: string;
  financialRiskInr: number;
}

export interface VendorSla {
  id: string;
  vendorName: string;
  contractRef: string;
  breachType: 'temp_excursion' | 'late_delivery' | 'damaged_cargo';
  clauseNumber: string;
  thresholdRule: string;
  penaltyPerBreachInr: number;
  documentId: string;
}

export interface DecisionBrief {
  id: string;
  sessionId: string | null;
  title: string;
  siteId: SiteId;
  rootCause: string;
  recommendedAction: string;
  estimatedImpactInr: number;
  citationIds: string[];
  status: DecisionStatus;
  createdBy: string;
  createdByName?: string;
  approvedBy: string | null;
  approvedByName?: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  eventType: AuditEventType;
  userId: string;
  userRole: Role;
  resource: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export const ROLE_META: Record<
  Role,
  {
    label: string;
    shortLabel: string;
    description: string;
    allowedRoutes: string[];
    allowedTools: string[];
    canApproveHighValue: boolean;
    canUploadDocs: boolean;
  }
> = {
  VP_OPERATIONS: {
    label: 'VP of Operations',
    shortLabel: 'VP Ops',
    description:
      'Full multi-site visibility (Pune, Bengaluru, Mumbai), executive financial memos (L1–L4), and approval authority for Decision Briefs > ₹1,00,000.',
    allowedRoutes: ['/workspace', '/analytics', '/decisions', '/knowledge'],
    allowedTools: [
      'query_ops_kpis',
      'search_enterprise_docs',
      'check_vendor_sla_penalty',
      'create_decision_brief',
      'escalate_site_alert',
    ],
    canApproveHighValue: true,
    canUploadDocs: false,
  },
  SITE_MANAGER: {
    label: 'Hub Operations Manager',
    shortLabel: 'Pune Site Mgr',
    description:
      'Scoped strictly to Pune Hub operational KPIs & SOPs (L1–L2). Blocked from other hubs and L4 executive margin memos.',
    allowedRoutes: ['/workspace', '/analytics', '/decisions', '/knowledge'],
    allowedTools: [
      'query_ops_kpis',
      'search_enterprise_docs',
      'check_vendor_sla_penalty',
      'create_decision_brief',
      'escalate_site_alert',
    ],
    canApproveHighValue: false,
    canUploadDocs: false,
  },
  PROCUREMENT_COMPLIANCE: {
    label: 'Procurement & Compliance Analyst',
    shortLabel: 'Procurement',
    description:
      'Full access to Vendor SLA contracts & compliance manuals (L1, L3), SLA penalty calculations, and policy document ingestion.',
    allowedRoutes: ['/workspace', '/knowledge', '/decisions'],
    allowedTools: [
      'search_enterprise_docs',
      'check_vendor_sla_penalty',
      'create_decision_brief',
    ],
    canApproveHighValue: false,
    canUploadDocs: true,
  },
  SYSTEM_ADMIN: {
    label: 'Governance & IT Admin',
    shortLabel: 'IT Admin',
    description:
      'Manages knowledge vault RBAC tagging, reviews immutable ACCESS_DENIED audit logs, and runs compliance evaluation checks.',
    allowedRoutes: ['/workspace', '/analytics', '/decisions', '/knowledge', '/admin/access'],
    allowedTools: ['search_enterprise_docs'],
    canApproveHighValue: false,
    canUploadDocs: true,
  },
};

export const SITE_LABELS: Record<SiteId, string> = {
  PUNE_HUB: 'Pune Cold-Chain Hub',
  BLR_HUB: 'Bengaluru Fulfillment Center',
  MUM_HUB: 'Mumbai Port Depot',
  ALL: 'All Regional Hubs',
};

export const TIER_LABELS: Record<DataTier, string> = {
  L1_PUBLIC: 'L1 · Public SOP',
  L2_SITE_OPS: 'L2 · Site Ops',
  L3_CONTRACT_SLA: 'L3 · Vendor SLA',
  L4_EXECUTIVE: 'L4 · Executive',
};
