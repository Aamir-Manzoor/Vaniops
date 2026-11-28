import crypto from 'node:crypto';
import { getDb, logAudit } from './db';
import { hybridSearchDocs } from './rag';
import { ROLE_META, SITE_LABELS, type DocumentCategory, type SiteId, type UserSession } from './types';

export interface ToolExecutionResponse {
  callId: string;
  toolName: string;
  status: 'ok' | 'access_denied' | 'error';
  resultForModel: Record<string, unknown>;
  visualPayload: {
    type: 'kpi_chart' | 'citations' | 'sla_card' | 'decision_brief' | 'alert_banner' | 'access_denied';
    data: Record<string, unknown>;
  } | null;
}

/**
 * Gemini 3.8 Live API Function Declarations (ALL behavior: "NON_BLOCKING")
 * Filtered per-role when minting ephemeral tokens.
 */
export const ALL_GEMINI_TOOL_DECLARATIONS = [
  {
    name: 'query_ops_kpis',
    behavior: 'NON_BLOCKING',
    description:
      'Query structured operational KPIs (cold-chain compliance %, temperature excursions, on-time dispatch %, stockout SKUs, financial risk) for a warehouse hub.',
    parameters: {
      type: 'OBJECT',
      properties: {
        site_id: {
          type: 'STRING',
          enum: ['PUNE_HUB', 'BLR_HUB', 'MUM_HUB', 'ALL'],
          description: 'Target warehouse hub ID.',
        },
        metric_type: {
          type: 'STRING',
          enum: ['cold_chain', 'dispatch_sla', 'inventory', 'summary'],
          description: 'KPI category to inspect.',
        },
        days: {
          type: 'INTEGER',
          description: 'Number of recent days (default 14).',
        },
      },
      required: ['site_id', 'metric_type'],
    },
  },
  {
    name: 'search_enterprise_docs',
    behavior: 'NON_BLOCKING',
    description:
      'Search enterprise SOPs, Vendor SLAs, compliance manuals, and executive memos with strict RBAC filtering. Always returns exact document ID, section/page reference, and quoted excerpt.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: {
          type: 'STRING',
          description: 'Natural language search query (English or Hinglish terms).',
        },
        category: {
          type: 'STRING',
          enum: ['SOP', 'VENDOR_SLA', 'COMPLIANCE', 'EXEC_MEMO'],
          description: 'Optional document category filter.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'check_vendor_sla_penalty',
    behavior: 'NON_BLOCKING',
    description:
      'Deterministically calculate contractual vendor SLA penalty exposure in INR by combining live hub breach counts with contract penalty rates.',
    parameters: {
      type: 'OBJECT',
      properties: {
        vendor_name: {
          type: 'STRING',
          description: 'Carrier or vendor name, e.g. ColdTrans Logistics or SwiftHaul Express.',
        },
        site_id: {
          type: 'STRING',
          enum: ['PUNE_HUB', 'BLR_HUB', 'MUM_HUB'],
        },
        breach_type: {
          type: 'STRING',
          enum: ['temp_excursion', 'late_delivery', 'damaged_cargo'],
        },
      },
      required: ['vendor_name', 'site_id', 'breach_type'],
    },
  },
  {
    name: 'create_decision_brief',
    behavior: 'NON_BLOCKING',
    description:
      'Log a structured, auditable Enterprise Decision Brief based on cited evidence. Financial exposures > ₹1,00,000 automatically route to VP_OPERATIONS for approval.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        site_id: { type: 'STRING', enum: ['PUNE_HUB', 'BLR_HUB', 'MUM_HUB', 'ALL'] },
        root_cause: { type: 'STRING' },
        recommended_action: { type: 'STRING' },
        estimated_impact_inr: { type: 'INTEGER' },
        citation_ids: {
          type: 'ARRAY',
          items: { type: 'STRING' },
        },
      },
      required: ['title', 'site_id', 'root_cause', 'recommended_action', 'estimated_impact_inr'],
    },
  },
  {
    name: 'escalate_site_alert',
    behavior: 'NON_BLOCKING',
    description: 'Log a HIGH or CRITICAL operational escalation alert for a hub into the immutable audit queue.',
    parameters: {
      type: 'OBJECT',
      properties: {
        site_id: { type: 'STRING', enum: ['PUNE_HUB', 'BLR_HUB', 'MUM_HUB'] },
        severity: { type: 'STRING', enum: ['HIGH', 'CRITICAL'] },
        summary: { type: 'STRING' },
        related_brief_id: { type: 'STRING' },
      },
      required: ['site_id', 'severity', 'summary'],
    },
  },
] as const;

export function getAllowedToolDeclarationsForUser(user: UserSession) {
  const allowed = ROLE_META[user.role].allowedTools;
  return ALL_GEMINI_TOOL_DECLARATIONS.filter((t) => allowed.includes(t.name));
}

export async function executeEnterpriseTool(params: {
  user: UserSession;
  sessionId?: string;
  callId: string;
  toolName: string;
  args: Record<string, unknown>;
}): Promise<ToolExecutionResponse> {
  const { user, sessionId, callId, toolName, args } = params;
  const allowedTools = ROLE_META[user.role].allowedTools;

  // 1. Verify role is allowed to call this tool at all
  if (!allowedTools.includes(toolName)) {
    logAudit({
      eventType: 'ACCESS_DENIED',
      userId: user.id,
      userRole: user.role,
      resource: `TOOL:${toolName}`,
      details: { reason: `Role ${user.role} is not permitted to invoke ${toolName}` },
    });
    return {
      callId,
      toolName,
      status: 'access_denied',
      resultForModel: {
        error: `Access denied: role ${user.role} is not authorized to run ${toolName}. Politely inform the user without guessing any restricted data.`,
      },
      visualPayload: {
        type: 'access_denied',
        data: {
          toolName,
          role: user.role,
          message: `Role ${ROLE_META[user.role].label} is not authorized to invoke ${toolName}. Event recorded in audit_logs.`,
        },
      },
    };
  }

  const db = getDb();

  // 2. Dispatch tool
  if (toolName === 'query_ops_kpis') {
    const requestedSite = String(args.site_id || (user.siteId === 'ALL' ? 'PUNE_HUB' : user.siteId)) as SiteId;
    const metricType = String(args.metric_type || 'summary');
    const days = Math.min(Math.max(Number(args.days || 14), 1), 30);

    if (user.role === 'SITE_MANAGER' && requestedSite !== user.siteId) {
      logAudit({
        eventType: 'ACCESS_DENIED',
        userId: user.id,
        userRole: user.role,
        resource: `KPI:${requestedSite}`,
        details: { reason: `Site Manager (${user.siteId}) requested KPIs for ${requestedSite}` },
      });
      return {
        callId,
        toolName,
        status: 'access_denied',
        resultForModel: {
          status: 'access_denied',
          reason: `Access restricted: your role (${ROLE_META[user.role].label}) is scoped strictly to ${SITE_LABELS[user.siteId]}. You cannot view ${SITE_LABELS[requestedSite] || requestedSite}.`,
        },
        visualPayload: {
          type: 'access_denied',
          data: {
            toolName,
            requestedResource: requestedSite,
            message: `Blocked cross-hub KPI query for ${requestedSite}. Scoped strictly to ${user.siteId}.`,
          },
        },
      };
    }

    const querySite = requestedSite === 'ALL' ? 'PUNE_HUB' : requestedSite;
    const rows = db
      .prepare(
        `SELECT snapshot_date, cold_chain_compliance_pct, on_time_dispatch_pct,
                temp_excursions_count, stockout_skus_count, primary_carrier, financial_risk_inr
         FROM kpi_snapshots
         WHERE site_id = ?
         ORDER BY snapshot_date DESC
         LIMIT ?`
      )
      .all(querySite, days) as Array<Record<string, unknown>>;

    const series = rows.reverse().map((r) => ({ ...r }));
    const latest = series[series.length - 1] ?? {};
    const first = series[0] ?? {};
    const totalExcursions = series.reduce((s, r) => s + Number(r.temp_excursions_count || 0), 0);
    const totalRiskInr = series.reduce((s, r) => s + Number(r.financial_risk_inr || 0), 0);

    logAudit({
      eventType: 'TOOL_CALL',
      userId: user.id,
      userRole: user.role,
      resource: `KPI:${querySite}`,
      details: { metricType, days, rowsReturned: series.length },
    });

    const summary = {
      siteId: querySite,
      siteName: SITE_LABELS[querySite],
      metricType,
      dateRange: `${first.snapshot_date || ''} to ${latest.snapshot_date || ''}`,
      latestColdChainPct: latest.cold_chain_compliance_pct,
      baselineColdChainPct: first.cold_chain_compliance_pct,
      latestDispatchPct: latest.on_time_dispatch_pct,
      totalExcursions,
      primaryCarrier: latest.primary_carrier,
      totalFinancialRiskInr: totalRiskInr,
      sourceCitation: `SQL:kpi_snapshots (${querySite}, as of ${latest.snapshot_date})`,
    };

    return {
      callId,
      toolName,
      status: 'ok',
      resultForModel: summary,
      visualPayload: {
        type: 'kpi_chart',
        data: { summary, series },
      },
    };
  }

  if (toolName === 'search_enterprise_docs') {
    const query = String(args.query || '');
    const category = args.category ? (String(args.category) as DocumentCategory) : undefined;

    const search = await hybridSearchDocs({ user, query, category, limit: 4 });

    if (search.accessDeniedDetected) {
      return {
        callId,
        toolName,
        status: 'access_denied',
        resultForModel: {
          status: 'access_denied',
          reason: `The requested information resides in a restricted tier (${search.blockedTiers.join(', ')}) above your role clearance (${user.role}). Politely explain the access restriction without guessing any confidential numbers.`,
        },
        visualPayload: {
          type: 'access_denied',
          data: {
            toolName,
            query,
            blockedTiers: search.blockedTiers,
            message: `Blocked access to ${search.blockedTiers.join(', ')} documents for ${ROLE_META[user.role].label}. Logged to audit_logs.`,
          },
        },
      };
    }

    logAudit({
      eventType: 'TOOL_CALL',
      userId: user.id,
      userRole: user.role,
      resource: 'DOCS:HYBRID_SEARCH',
      details: { query, hits: search.hits.length, usedVectorSearch: search.usedVectorSearch },
    });

    return {
      callId,
      toolName,
      status: 'ok',
      resultForModel: {
        query,
        matchedCount: search.hits.length,
        citations: search.hits.map((h) => ({
          chunkId: h.chunkId,
          documentId: h.documentId,
          title: h.documentTitle,
          sectionRef: h.sectionRef,
          tier: h.tier,
          excerpt: h.content,
        })),
      },
      visualPayload: {
        type: 'citations',
        data: { query, hits: search.hits, usedVectorSearch: search.usedVectorSearch },
      },
    };
  }

  if (toolName === 'check_vendor_sla_penalty') {
    const vendorName = String(args.vendor_name || 'ColdTrans Logistics');
    const siteId = String(args.site_id || (user.siteId === 'ALL' ? 'PUNE_HUB' : user.siteId)) as SiteId;
    const breachType = String(args.breach_type || 'temp_excursion');

    if (user.role === 'SITE_MANAGER' && siteId !== user.siteId) {
      logAudit({
        eventType: 'ACCESS_DENIED',
        userId: user.id,
        userRole: user.role,
        resource: `SLA:${siteId}`,
        details: { reason: `Site Manager (${user.siteId}) requested SLA penalty for ${siteId}` },
      });
      return {
        callId,
        toolName,
        status: 'access_denied',
        resultForModel: {
          status: 'access_denied',
          reason: `Access restricted to ${user.siteId} only.`,
        },
        visualPayload: {
          type: 'access_denied',
          data: { toolName, message: `Blocked cross-hub SLA check for ${siteId}.` },
        },
      };
    }

    const sla = db
      .prepare(
        `SELECT * FROM vendor_slas
         WHERE lower(vendor_name) LIKE ? OR breach_type = ?
         LIMIT 1`
      )
      .get(`%${vendorName.toLowerCase().split(' ')[0]}%`, breachType) as Record<string, unknown> | undefined;

    const kpiAgg = db
      .prepare(
        `SELECT SUM(temp_excursions_count) as excursions,
                MIN(cold_chain_compliance_pct) as min_cold_pct
         FROM kpi_snapshots
         WHERE site_id = ?`
      )
      .get(siteId) as { excursions: number | null; min_cold_pct: number | null };

    const breachCount =
      breachType === 'temp_excursion'
        ? Math.max(Number(kpiAgg.excursions || 0), 0)
        : 2;
    const unitPenalty = Number(sla?.penalty_per_breach_inr || 45000);
    const totalClaimableInr = breachCount * unitPenalty;
    const requiresVpApproval = totalClaimableInr > 100000;

    logAudit({
      eventType: 'TOOL_CALL',
      userId: user.id,
      userRole: user.role,
      resource: `SLA:${sla?.contract_ref || vendorName}`,
      details: { siteId, breachType, breachCount, totalClaimableInr },
    });

    const payload = {
      vendorName: String(sla?.vendor_name || vendorName),
      contractRef: String(sla?.contract_ref || 'MSA-CT-2026'),
      clauseNumber: String(sla?.clause_number || 'Clause 7.4'),
      thresholdRule: String(sla?.threshold_rule || 'Temperature > 8°C for > 30 minutes'),
      siteId,
      breachType,
      breachCount,
      unitPenaltyInr: unitPenalty,
      totalClaimableInr,
      requiresVpApproval,
      documentId: String(sla?.document_id || 'DOC-SLA-01'),
    };

    return {
      callId,
      toolName,
      status: 'ok',
      resultForModel: payload,
      visualPayload: {
        type: 'sla_card',
        data: payload,
      },
    };
  }

  if (toolName === 'create_decision_brief') {
    const title = String(args.title || 'Operational Decision Brief');
    const siteId = String(args.site_id || (user.siteId === 'ALL' ? 'PUNE_HUB' : user.siteId)) as SiteId;
    const rootCause = String(args.root_cause || 'Identified via live voice KPI & SLA review.');
    const recommendedAction = String(args.recommended_action || 'Initiate SOP mitigation and carrier SLA claim.');
    const estimatedImpactInr = Number(args.estimated_impact_inr || 0);
    const citationIds = Array.isArray(args.citation_ids)
      ? args.citation_ids.map(String)
      : ['CHK-SLA01-1', 'CHK-SOP01-1'];

    const status =
      estimatedImpactInr > 100000 && user.role !== 'VP_OPERATIONS'
        ? 'PENDING_APPROVAL'
        : user.role === 'VP_OPERATIONS'
        ? 'APPROVED'
        : 'DRAFT';

    const id = `DB-2026-${crypto.randomInt(100, 999)}`;
    db.prepare(
      `INSERT INTO decision_briefs
        (id, session_id, title, site_id, root_cause, recommended_action, estimated_impact_inr, citation_ids, status, created_by, approved_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      sessionId ?? null,
      title,
      siteId,
      rootCause,
      recommendedAction,
      estimatedImpactInr,
      JSON.stringify(citationIds),
      status,
      user.id,
      status === 'APPROVED' ? user.id : null
    );

    logAudit({
      eventType: 'DECISION_CREATED',
      userId: user.id,
      userRole: user.role,
      resource: id,
      details: { siteId, estimatedImpactInr, status, via: 'voice_tool' },
    });

    const brief = {
      id,
      title,
      siteId,
      rootCause,
      recommendedAction,
      estimatedImpactInr,
      citationIds,
      status,
      createdByName: user.name,
    };

    return {
      callId,
      toolName,
      status: 'ok',
      resultForModel: {
        ...brief,
        note:
          status === 'PENDING_APPROVAL'
            ? 'Because financial exposure exceeds ₹1,00,000, this Decision Brief has been routed to VP_OPERATIONS for sign-off.'
            : 'Decision Brief logged and persisted to the audit trail.',
      },
      visualPayload: {
        type: 'decision_brief',
        data: brief,
      },
    };
  }

  if (toolName === 'escalate_site_alert') {
    const siteId = String(args.site_id || 'PUNE_HUB');
    const severity = String(args.severity || 'HIGH');
    const summary = String(args.summary || 'Operational escalation triggered via VaniOps.');
    const relatedBriefId = args.related_brief_id ? String(args.related_brief_id) : null;

    const auditId = logAudit({
      eventType: 'TOOL_CALL',
      userId: user.id,
      userRole: user.role,
      resource: `ALERT:${siteId}`,
      details: { severity, summary, relatedBriefId },
    });

    return {
      callId,
      toolName,
      status: 'ok',
      resultForModel: {
        alertId: auditId,
        siteId,
        severity,
        summary,
        dispatched: true,
      },
      visualPayload: {
        type: 'alert_banner',
        data: { alertId: auditId, siteId, severity, summary, relatedBriefId },
      },
    };
  }

  return {
    callId,
    toolName,
    status: 'error',
    resultForModel: { error: `Unknown tool: ${toolName}` },
    visualPayload: null,
  };
}
