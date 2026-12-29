import { Hono } from 'hono';
import {
  computeBalances,
  parsePaiseString,
  serializePaise,
  summarizeBillForPeriod,
} from '../../others/shared/financial/money';
import { apiFail, requireVerifiedUser } from '../middleware/auth';
import type { WorkerBindings } from '../utils/env';

export const dashboard = new Hono<{ Bindings: WorkerBindings }>();

// GET /api/dashboard — real cross-space overview using caller-scoped RLS only.
// Strictly preserves workspace boundaries (never collapses net balances across spaces or private IOUs).
dashboard.get('/', async (c) => {
  const auth = await requireVerifiedUser(c);
  if (auth instanceof Response) return auth;

  const currentPeriod = new Date().toISOString().slice(0, 7);
  const nowIso = new Date().toISOString();

  const [memRes, wsRes, iouRes] = await Promise.all([
    auth.client
      .from('workspace_members')
      .select('id,workspace_id,role,status')
      .eq('user_id', auth.user.id)
      .eq('status', 'active'),
    auth.client.from('workspaces').select('id,name,type,status').eq('status', 'active'),
    auth.client.from('ious').select('id,status').in('status', ['pending', 'active']),
  ]);

  if (memRes.error || wsRes.error || iouRes.error) {
    return apiFail(c, 503, 'DASHBOARD_UNAVAILABLE', 'Could not load dashboard summary.');
  }

  const wsMap = new Map<string, { id: string; name: string; type: 'household' | 'trip' }>();
  for (const w of wsRes.data ?? []) {
    wsMap.set(String(w.id), {
      id: String(w.id),
      name: String(w.name),
      type: w.type === 'trip' ? 'trip' : 'household',
    });
  }

  const myMembers = (memRes.data ?? []).filter((m) => wsMap.has(String(m.workspace_id)));
  const myMemberIds = new Set(myMembers.map((m) => String(m.id)));
  const myMemberByWs = new Map<string, string>();
  const adminWsIds: string[] = [];
  const wsIds: string[] = [];
  for (const m of myMembers) {
    const wid = String(m.workspace_id);
    myMemberByWs.set(wid, String(m.id));
    wsIds.push(wid);
    if (m.role === 'owner' || m.role === 'admin') adminWsIds.push(wid);
  }

  const iouList = iouRes.data ?? [];
  const iouCounts = {
    pending: iouList.filter((i) => i.status === 'pending').length,
    active: iouList.filter((i) => i.status === 'active').length,
  };

  if (wsIds.length === 0) {
    return c.json({
      data: {
        current_period: currentPeriod,
        workspace_balances: [],
        upcoming_bills: [],
        open_chores: [],
        upcoming_trips: [],
        pending_approvals: [],
        pending_settlements: [],
        active_invitations: [],
        due_expenses: [],
        iou_counts: iouCounts,
        unread_messages_count: 0,
        open_polls_count: 0,
      },
    });
  }

  const [
    billsRes,
    billPayRes,
    choresRes,
    choreTplRes,
    tripsRes,
    approvalsRes,
    pendingSetRes,
    effRevsRes,
    payersRes,
    splitsRes,
    confSetRes,
    invitesRes,
    msgMetaRes,
    readMetaRes,
    openPollsRes,
  ] = await Promise.all([
    auth.client
      .from('bill_templates')
      .select('id,workspace_id,title,due_day,expected_minor,active')
      .in('workspace_id', wsIds)
      .eq('active', true),
    auth.client
      .from('bill_payments')
      .select('bill_template_id,amount_minor,billing_period')
      .in('workspace_id', wsIds)
      .eq('billing_period', currentPeriod),
    auth.client
      .from('chore_occurrences')
      .select('id,workspace_id,chore_template_id,assigned_member_id,due_on,status')
      .in('workspace_id', wsIds)
      .eq('status', 'open')
      .order('due_on', { ascending: true })
      .limit(20),
    auth.client.from('chore_templates').select('id,title').in('workspace_id', wsIds),
    auth.client
      .from('trip_details')
      .select('workspace_id,origin,destinations,start_date,end_date,lifecycle')
      .in('workspace_id', wsIds)
      .in('lifecycle', ['planning', 'upcoming', 'in_progress']),
    auth.client
      .from('expense_revision_approvals')
      .select('revision_id,workspace_id,member_id,decision')
      .in('workspace_id', wsIds)
      .eq('decision', 'pending'),
    auth.client
      .from('settlements')
      .select('id,workspace_id,to_member_id,amount_minor,settled_on,status')
      .in('workspace_id', wsIds)
      .eq('status', 'pending'),
    auth.client
      .from('expense_revisions')
      .select('id,expense_id,workspace_id,title,due_on,total_minor,status')
      .in('workspace_id', wsIds)
      .eq('status', 'effective'),
    auth.client
      .from('expense_payers')
      .select('workspace_id,revision_id,member_id,paid_minor')
      .in('workspace_id', wsIds),
    auth.client
      .from('expense_splits')
      .select('workspace_id,revision_id,member_id,owed_minor')
      .in('workspace_id', wsIds),
    auth.client
      .from('settlements')
      .select('workspace_id,from_member_id,to_member_id,amount_minor,status')
      .in('workspace_id', wsIds)
      .in('status', ['confirmed', 'recorded_manual']),
    adminWsIds.length > 0
      ? auth.client
          .from('workspace_invitations')
          .select('id,workspace_id,label,expires_at,uses_count,max_uses,revoked_at')
          .in('workspace_id', adminWsIds)
          .is('revoked_at', null)
          .gt('expires_at', nowIso)
          .limit(20)
      : Promise.resolve({ data: [], error: null }),
    auth.client
      .from('workspace_messages')
      .select('workspace_id,sender_id,created_at')
      .in('workspace_id', wsIds)
      .order('created_at', { ascending: false })
      .limit(200),
    auth.client
      .from('workspace_read_state')
      .select('workspace_id,last_read_at')
      .in('workspace_id', wsIds)
      .eq('user_id', auth.user.id),
    auth.client.from('workspace_polls').select('id').in('workspace_id', wsIds).eq('status', 'open'),
  ]);

  if (
    billsRes.error ||
    billPayRes.error ||
    choresRes.error ||
    choreTplRes.error ||
    tripsRes.error ||
    approvalsRes.error ||
    pendingSetRes.error ||
    effRevsRes.error ||
    payersRes.error ||
    splitsRes.error ||
    confSetRes.error ||
    invitesRes.error ||
    msgMetaRes.error ||
    readMetaRes.error ||
    openPollsRes.error
  ) {
    return apiFail(c, 503, 'DASHBOARD_UNAVAILABLE', 'Could not load dashboard activity.');
  }

  // Bills with outstanding balance in current period
  const paymentsByBill = new Map<string, { amount_minor: bigint; billing_period: string }[]>();
  for (const p of billPayRes.data ?? []) {
    const bid = String(p.bill_template_id);
    const list = paymentsByBill.get(bid) ?? [];
    list.push({
      amount_minor: parsePaiseString(String(p.amount_minor)),
      billing_period: String(p.billing_period),
    });
    paymentsByBill.set(bid, list);
  }
  const upcomingBills = (billsRes.data ?? [])
    .map((b) => {
      const ws = wsMap.get(String(b.workspace_id));
      const summary = summarizeBillForPeriod(
        parsePaiseString(String(b.expected_minor)),
        paymentsByBill.get(String(b.id)) ?? [],
        currentPeriod,
      );
      return {
        id: String(b.id),
        workspace_id: String(b.workspace_id),
        workspace_name: ws?.name ?? 'Household',
        title: String(b.title),
        due_day: Number(b.due_day),
        expected_minor: serializePaise(summary.expected_minor),
        paid_minor: serializePaise(summary.paid_minor),
        outstanding_minor: serializePaise(summary.outstanding_minor),
        status: summary.status,
      };
    })
    .filter((b) => b.status === 'unpaid' || b.status === 'partial')
    .sort((a, b) => a.due_day - b.due_day);

  // Chores
  const choreTitles = new Map((choreTplRes.data ?? []).map((t) => [String(t.id), String(t.title)]));
  const openChores = (choresRes.data ?? []).map((o) => ({
    id: String(o.id),
    workspace_id: String(o.workspace_id),
    workspace_name: wsMap.get(String(o.workspace_id))?.name ?? 'Household',
    title: choreTitles.get(String(o.chore_template_id)) ?? 'Chore',
    due_on: String(o.due_on),
    assigned_to_me: myMemberIds.has(String(o.assigned_member_id)),
  }));

  // Trips
  const upcomingTrips = (tripsRes.data ?? []).map((t) => ({
    workspace_id: String(t.workspace_id),
    workspace_name: wsMap.get(String(t.workspace_id))?.name ?? 'Trip',
    origin: t.origin ? String(t.origin) : null,
    destinations: Array.isArray(t.destinations) ? t.destinations.map(String) : [],
    start_date: t.start_date ? String(t.start_date) : null,
    end_date: t.end_date ? String(t.end_date) : null,
    lifecycle: String(t.lifecycle),
  }));

  // Pending approvals strictly for caller's member IDs
  const pendingApprovals = (approvalsRes.data ?? [])
    .filter((a) => myMemberIds.has(String(a.member_id)))
    .map((a) => ({
      revision_id: String(a.revision_id),
      workspace_id: String(a.workspace_id),
      workspace_name: wsMap.get(String(a.workspace_id))?.name ?? 'Workspace',
    }));

  // Pending settlements awaiting caller confirmation (recipient only)
  const pendingSettlements = (pendingSetRes.data ?? [])
    .filter((s) => myMemberIds.has(String(s.to_member_id)))
    .map((s) => ({
      settlement_id: String(s.id),
      workspace_id: String(s.workspace_id),
      workspace_name: wsMap.get(String(s.workspace_id))?.name ?? 'Workspace',
      amount_minor: serializePaise(parsePaiseString(String(s.amount_minor))),
      settled_on: String(s.settled_on),
    }));

  // Per-workspace balances strictly derived (never merged across spaces!)
  const effRevSet = new Set((effRevsRes.data ?? []).map((r) => String(r.id)));
  const workspaceBalances = wsIds.map((wid) => {
    const ws = wsMap.get(wid)!;
    const revMap = new Map<
      string,
      {
        payers: { member_id: string; paid_minor: bigint }[];
        splits: { member_id: string; owed_minor: bigint }[];
      }
    >();
    for (const p of payersRes.data ?? []) {
      const rid = String(p.revision_id);
      if (String(p.workspace_id) !== wid || !effRevSet.has(rid)) continue;
      const entry = revMap.get(rid) ?? { payers: [], splits: [] };
      entry.payers.push({
        member_id: String(p.member_id),
        paid_minor: parsePaiseString(String(p.paid_minor)),
      });
      revMap.set(rid, entry);
    }
    for (const s of splitsRes.data ?? []) {
      const rid = String(s.revision_id);
      if (String(s.workspace_id) !== wid || !effRevSet.has(rid)) continue;
      const entry = revMap.get(rid) ?? { payers: [], splits: [] };
      entry.splits.push({
        member_id: String(s.member_id),
        owed_minor: parsePaiseString(String(s.owed_minor)),
      });
      revMap.set(rid, entry);
    }
    const wsConfSet = (confSetRes.data ?? [])
      .filter((s) => String(s.workspace_id) === wid)
      .map((s) => ({
        from_member_id: String(s.from_member_id),
        to_member_id: String(s.to_member_id),
        amount_minor: parsePaiseString(String(s.amount_minor)),
        status: s.status as 'confirmed' | 'recorded_manual',
      }));
    const balances = computeBalances({
      expenses: [...revMap.values()],
      settlements: wsConfSet,
    });
    const myMid = myMemberByWs.get(wid) ?? '';
    return {
      workspace_id: wid,
      workspace_name: ws.name,
      workspace_type: ws.type,
      net_minor: serializePaise(balances.get(myMid) ?? 0n),
    };
  });

  // Due-dated effective shared expenses (for reminder center)
  const dueExpenses = (effRevsRes.data ?? [])
    .filter((r) => r.due_on !== null && r.due_on !== undefined)
    .map((r) => ({
      expense_id: String(r.expense_id),
      workspace_id: String(r.workspace_id),
      workspace_name: wsMap.get(String(r.workspace_id))?.name ?? 'Workspace',
      title: String(r.title),
      due_on: String(r.due_on),
      total_minor: serializePaise(parsePaiseString(String(r.total_minor))),
    }))
    .sort((a, b) => a.due_on.localeCompare(b.due_on))
    .slice(0, 20);

  const activeInvitations = (invitesRes.data ?? [])
    .filter((inv) => Number(inv.uses_count) < Number(inv.max_uses))
    .map((inv) => ({
      id: String(inv.id),
      workspace_id: String(inv.workspace_id),
      workspace_name: wsMap.get(String(inv.workspace_id))?.name ?? 'Workspace',
      label: inv.label ? String(inv.label) : null,
      expires_at: String(inv.expires_at),
      uses_count: Number(inv.uses_count),
      max_uses: Number(inv.max_uses),
    }));

  const readByWs = new Map<string, number>();
  for (const r of readMetaRes.data ?? []) {
    readByWs.set(String(r.workspace_id), Date.parse(String(r.last_read_at)));
  }
  const unreadMessagesCount = (msgMetaRes.data ?? []).filter(
    (m) =>
      m.sender_id !== auth.user.id &&
      Date.parse(String(m.created_at)) > (readByWs.get(String(m.workspace_id)) ?? 0),
  ).length;
  const openPollsCount = (openPollsRes.data ?? []).length;

  return c.json({
    data: {
      current_period: currentPeriod,
      workspace_balances: workspaceBalances,
      upcoming_bills: upcomingBills,
      open_chores: openChores,
      upcoming_trips: upcomingTrips,
      pending_approvals: pendingApprovals,
      pending_settlements: pendingSettlements,
      active_invitations: activeInvitations,
      due_expenses: dueExpenses,
      iou_counts: iouCounts,
      unread_messages_count: unreadMessagesCount,
      open_polls_count: openPollsCount,
    },
  });
});
