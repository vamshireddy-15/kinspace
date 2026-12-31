import { parsePaiseString } from '../../../others/shared/financial/money';
import type { DashboardSnapshot } from '../../../others/shared/schemas/dashboard';

export function billPaymentPercent(paid: string, expected: string): number {
  const total = parsePaiseString(expected);
  const amount = parsePaiseString(paid);
  if (total <= 0n || amount <= 0n) return 0;
  // Only the bounded visual percentage is converted to a number; money remains integer paise.
  return amount >= total ? 100 : Number((amount * 100n) / total);
}

export function workspaceTab(id: string, tab: 'expenses' | 'balances' | 'living' | 'travel') {
  return `/workspaces/${id}?tab=${tab}`;
}

export function dashboardActions(data: DashboardSnapshot) {
  return [
    ...data.pending_approvals.map((item) => ({
      id: `approval-${item.revision_id}`,
      kind: 'approval' as const,
      title: 'Review an expense correction',
      detail: item.workspace_name,
      to: workspaceTab(item.workspace_id, 'expenses'),
    })),
    ...data.pending_settlements.map((item) => ({
      id: `settlement-${item.settlement_id}`,
      kind: 'settlement' as const,
      title: 'Confirm a repayment',
      detail: item.workspace_name,
      to: workspaceTab(item.workspace_id, 'balances'),
    })),
    ...data.open_chores
      .filter((item) => item.assigned_to_me)
      .map((item) => ({
        id: `chore-${item.id}`,
        kind: 'chore' as const,
        title: item.title,
        detail: `${item.workspace_name} · Due ${item.due_on}`,
        to: workspaceTab(item.workspace_id, 'living'),
      })),
  ];
}
