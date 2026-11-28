import type { DatabaseSync } from 'node:sqlite';

export function seedDatabase(db: DatabaseSync) {
  db.exec(`
    DELETE FROM audit_logs;
    DELETE FROM decision_briefs;
    DELETE FROM vendor_slas;
    DELETE FROM kpi_snapshots;
    DELETE FROM document_chunks_fts;
    DELETE FROM document_chunks;
    DELETE FROM documents;
    DELETE FROM users;
  `);

  // 1. Seed 4 Enterprise Personas
  const insertUser = db.prepare(
    `INSERT INTO users (id, email, name, title, role, site_id, allowed_tiers)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const users = [
    [
      'usr-vp-ops',
      'vp.ops@vaniops.io',
      'Ananya Deshmukh',
      'VP of Supply Chain Operations',
      'VP_OPERATIONS',
      'ALL',
      JSON.stringify(['L1_PUBLIC', 'L2_SITE_OPS', 'L3_CONTRACT_SLA', 'L4_EXECUTIVE']),
    ],
    [
      'usr-pune-mgr',
      'pune.mgr@vaniops.io',
      'Rohan Kulkarni',
      'Pune Hub Operations Manager',
      'SITE_MANAGER',
      'PUNE_HUB',
      JSON.stringify(['L1_PUBLIC', 'L2_SITE_OPS', 'L3_CONTRACT_SLA']),
    ],
    [
      'usr-procurement',
      'procurement@vaniops.io',
      'Meera Nair',
      'Procurement & Compliance Analyst',
      'PROCUREMENT_COMPLIANCE',
      'ALL',
      JSON.stringify(['L1_PUBLIC', 'L3_CONTRACT_SLA']),
    ],
    [
      'usr-admin',
      'admin@vaniops.io',
      'Vikram Rao',
      'Governance & IT Administrator',
      'SYSTEM_ADMIN',
      'ALL',
      JSON.stringify(['L1_PUBLIC', 'L2_SITE_OPS', 'L3_CONTRACT_SLA', 'L4_EXECUTIVE']),
    ],
  ];
  for (const u of users) insertUser.run(...u);

  // 2. Seed 6 Enterprise Documents (L1 - L4)
  const insertDoc = db.prepare(
    `INSERT INTO documents (id, title, category, tier, site_scope, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const docs = [
    ['DOC-SOP-01', 'Cold-Chain Excursion Emergency SOP v3.2', 'SOP', 'L1_PUBLIC', 'ALL', 'usr-admin'],
    ['DOC-SOP-02', 'Pune Hub Bay & Reefer Dock Escalation Runbook', 'SOP', 'L2_SITE_OPS', 'PUNE_HUB', 'usr-pune-mgr'],
    ['DOC-SLA-01', 'ColdTrans Logistics Master Service Agreement 2026', 'VENDOR_SLA', 'L3_CONTRACT_SLA', 'ALL', 'usr-procurement'],
    ['DOC-SLA-02', 'SwiftHaul Express Linehaul SLA 2026', 'VENDOR_SLA', 'L3_CONTRACT_SLA', 'ALL', 'usr-procurement'],
    ['DOC-EXEC-01', 'Q4 Multi-Hub Margin & Carrier Renegotiation Memo', 'EXEC_MEMO', 'L4_EXECUTIVE', 'ALL', 'usr-vp-ops'],
    ['DOC-COMP-01', 'FSSAI & Pharma GDP Audit Readiness Checklist', 'COMPLIANCE', 'L1_PUBLIC', 'ALL', 'usr-procurement'],
  ];
  for (const d of docs) insertDoc.run(...d);

  // 3. Seed Chunks + FTS5 index
  const insertChunk = db.prepare(
    `INSERT INTO document_chunks (id, document_id, section_ref, content, embedding_json)
     VALUES (?, ?, ?, ?, ?)`
  );
  const insertFts = db.prepare(
    `INSERT INTO document_chunks_fts (chunk_id, document_id, section_ref, content)
     VALUES (?, ?, ?, ?)`
  );

  const chunks: Array<[string, string, string, string]> = [
    [
      'CHK-SOP01-1',
      'DOC-SOP-01',
      'Section 3.1, Page 4',
      'Cold-Chain Excursion Threshold: Any pharmaceutical or fresh-produce pallet exposed to temperatures exceeding 8°C for more than 30 consecutive minutes must be immediately placed on QA Quarantine Hold and transferred to Backup Reefer Bay B2 within 15 minutes.',
    ],
    [
      'CHK-SOP01-2',
      'DOC-SOP-01',
      'Section 3.4, Page 6',
      'Mandatory Incident Logging: The Site Operations Manager must log a formal Decision Brief capturing carrier ID, telemetry excursion duration, pallet batch numbers, and estimated spoilage exposure. Exposures exceeding ₹1,00,000 require VP of Operations sign-off within 4 hours.',
    ],
    [
      'CHK-SOP02-1',
      'DOC-SOP-02',
      'Section 2.2, Page 3',
      'Pune Hub Reefer Dock Protocol: Docks 4 through 7 serve ColdTrans Logistics pharma arrivals. If Dock 5 pre-cooling fails or trailer telemetry shows > 8°C on arrival, reject gate-in clearance, trigger Backup Chiller Unit C2, and notify Pune QA Lead Priya Joshi.',
    ],
    [
      'CHK-SLA01-1',
      'DOC-SLA-01',
      'Clause 7.4, Page 14',
      'ColdTrans Logistics Temperature Excursion Penalty: ColdTrans guarantees continuous 2°C–8°C refrigeration across all Pune and West-Zone routes. Each verified temperature excursion exceeding 8°C for more than 30 minutes incurs a liquidated penalty of ₹45,000 per breach, deductible from the monthly freight invoice.',
    ],
    [
      'CHK-SLA01-2',
      'DOC-SLA-01',
      'Clause 7.5, Page 15',
      'Weekly Cold-Chain Compliance Rebate: If ColdTrans Logistics weekly cold-chain compliance at any hub drops below 95.0%, VaniOps is additionally entitled to a 15% freight rebate on that hub’s weekly billing and may reallocate up to 40% of volume to backup carrier BlueWave Reefer without termination fees.',
    ],
    [
      'CHK-SLA02-1',
      'DOC-SLA-02',
      'Clause 5.1, Page 9',
      'SwiftHaul Express Late-Dispatch Penalty: Linehaul vehicles arriving more than 90 minutes past scheduled dock slot at Bengaluru or Mumbai hubs incur a penalty of ₹25,000 per delayed dispatch. Three consecutive breaches trigger an automatic carrier performance review.',
    ],
    [
      'CHK-EXEC01-1',
      'DOC-EXEC-01',
      'Section 1.2, Page 2 (CONFIDENTIAL)',
      'Executive Margin Summary Q4 2026: Mumbai Port Depot gross operating margin rose to 24.8% (₹1.42 Cr net contribution), while Bengaluru Fulfillment Center held steady at 19.6%. Pune Hub margin compressed by 2.4% due to ColdTrans reefer failures.',
    ],
    [
      'CHK-EXEC01-2',
      'DOC-EXEC-01',
      'Section 3.1, Page 5 (CONFIDENTIAL)',
      'Board Carrier Renegotiation Mandate: VP Operations is authorized to terminate ColdTrans Logistics on Pune Pharma lanes if Q4 excursion penalties exceed ₹3,00,000 and shift 60% of capacity to BlueWave Reefer at a pre-negotiated 7% discount.',
    ],
    [
      'CHK-COMP01-1',
      'DOC-COMP-01',
      'Section 4.1, Page 7',
      'FSSAI & Pharma GDP Audit Readiness: Every temperature excursion above 8°C must have an immutable timestamped digital audit trail linking IoT logger readings, quarantine confirmation, and approver sign-off retained for 36 months.',
    ],
  ];

  for (const [id, docId, sec, content] of chunks) {
    insertChunk.run(id, docId, sec, content, null);
    insertFts.run(id, docId, sec, content);
  }

  // 4. Seed 14-day KPI Snapshots across 3 Hubs (Nov 15 – Nov 28, 2026)
  const insertKpi = db.prepare(
    `INSERT INTO kpi_snapshots
      (id, site_id, snapshot_date, cold_chain_compliance_pct, on_time_dispatch_pct, temp_excursions_count, stockout_skus_count, primary_carrier, financial_risk_inr)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const dates = [
    '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21',
    '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28',
  ];

  // Pune Hub: steady ~99% then sharp ColdTrans drop over last 4 days (total 4 excursions = ₹1,80,000)
  const puneCold = [99.2, 99.1, 99.3, 98.9, 99.0, 99.2, 99.1, 98.8, 99.0, 98.7, 96.2, 94.1, 92.6, 91.4];
  const puneExc = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1];
  const puneDisp = [97.4, 97.1, 97.6, 97.2, 97.5, 97.8, 97.3, 97.0, 96.8, 96.5, 95.2, 94.6, 93.9, 93.4];

  // Bengaluru Hub: healthy cold-chain, minor SwiftHaul dispatch dip
  const blrCold = [98.9, 99.0, 98.8, 99.1, 99.2, 98.7, 99.0, 99.1, 98.9, 99.0, 98.8, 98.9, 99.1, 99.0];
  const blrDisp = [96.8, 96.5, 96.2, 96.9, 97.0, 96.4, 96.1, 95.8, 96.2, 95.9, 94.8, 94.5, 95.1, 95.4];

  // Mumbai Port Depot: strong steady performance
  const mumCold = [98.4, 98.6, 98.5, 98.7, 98.8, 98.5, 98.6, 98.9, 98.7, 98.6, 98.8, 98.7, 98.9, 98.8];
  const mumDisp = [97.9, 98.1, 98.0, 97.8, 98.2, 98.0, 97.9, 98.3, 98.1, 98.0, 98.2, 98.1, 98.4, 98.3];

  dates.forEach((dt, i) => {
    insertKpi.run(
      `KPI-PUNE-${i + 1}`,
      'PUNE_HUB',
      dt,
      puneCold[i],
      puneDisp[i],
      puneExc[i],
      i >= 11 ? 7 : 2,
      'ColdTrans Logistics',
      puneExc[i] * 45000
    );
    insertKpi.run(
      `KPI-BLR-${i + 1}`,
      'BLR_HUB',
      dt,
      blrCold[i],
      blrDisp[i],
      0,
      i >= 10 ? 5 : 3,
      'SwiftHaul Express',
      i >= 11 ? 25000 : 0
    );
    insertKpi.run(
      `KPI-MUM-${i + 1}`,
      'MUM_HUB',
      dt,
      mumCold[i],
      mumDisp[i],
      0,
      1,
      'BlueWave Reefer',
      0
    );
  });

  // 5. Seed Vendor SLAs
  const insertSla = db.prepare(
    `INSERT INTO vendor_slas
      (id, vendor_name, contract_ref, breach_type, clause_number, threshold_rule, penalty_per_breach_inr, document_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertSla.run(
    'SLA-CT-01',
    'ColdTrans Logistics',
    'MSA-CT-2026',
    'temp_excursion',
    'Clause 7.4',
    'Temperature > 8°C for > 30 consecutive minutes',
    45000,
    'DOC-SLA-01'
  );
  insertSla.run(
    'SLA-SH-01',
    'SwiftHaul Express',
    'SLA-SH-2026',
    'late_delivery',
    'Clause 5.1',
    'Linehaul arrival > 90 minutes past scheduled dock slot',
    25000,
    'DOC-SLA-02'
  );

  // 6. Seed Initial Decision Briefs
  const insertBrief = db.prepare(
    `INSERT INTO decision_briefs
      (id, session_id, title, site_id, root_cause, recommended_action, estimated_impact_inr, citation_ids, status, created_by, approved_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertBrief.run(
    'DB-2026-041',
    'SES-INIT-01',
    'SwiftHaul Bengaluru Dock Delay Penalty Claim',
    'BLR_HUB',
    'Two consecutive linehaul arrivals exceeded the 90-minute grace window on Nov 26–27.',
    'Issue formal ₹50,000 SLA deduction notice under SwiftHaul Clause 5.1 and monitor next 3 dispatches.',
    50000,
    JSON.stringify(['CHK-SLA02-1']),
    'APPROVED',
    'usr-procurement',
    'usr-vp-ops'
  );
  insertBrief.run(
    'DB-2026-042',
    'SES-INIT-02',
    'Pune Hub ColdTrans Excursion Hold & ₹1.8L SLA Recovery',
    'PUNE_HUB',
    'Cold-chain compliance dropped from 99.1% to 91.4% due to 4 ColdTrans Logistics excursions > 8°C (Nov 25–28).',
    'Quarantine affected pharma pallets per SOP 3.1, claim ₹1,80,000 penalty + 15% weekly rebate under MSA Clause 7.4/7.5, and shift 40% volume to BlueWave Reefer.',
    180000,
    JSON.stringify(['CHK-SOP01-1', 'CHK-SLA01-1', 'CHK-SLA01-2']),
    'PENDING_APPROVAL',
    'usr-pune-mgr',
    null
  );

  // 7. Seed Initial Audit Logs
  const insertAudit = db.prepare(
    `INSERT INTO audit_logs (id, event_type, user_id, user_role, resource, details_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertAudit.run(
    'AUD-INIT0001',
    'DECISION_CREATED',
    'usr-pune-mgr',
    'SITE_MANAGER',
    'DB-2026-042',
    JSON.stringify({ estimatedImpactInr: 180000, routedTo: 'VP_OPERATIONS' })
  );
  insertAudit.run(
    'AUD-INIT0002',
    'ACCESS_DENIED',
    'usr-pune-mgr',
    'SITE_MANAGER',
    'DOC-EXEC-01',
    JSON.stringify({ reason: 'Role SITE_MANAGER lacks L4_EXECUTIVE clearance', query: 'Mumbai hub margins Q4' })
  );
}
