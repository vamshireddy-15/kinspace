import { describe, expect, it } from 'vitest';
import { dashboardSnapshotSchema } from '../../shared/schemas/dashboard';
import {
  billPaymentPercent,
  dashboardActions,
  workspaceTab,
} from '../../../frontend/features/dashboard/hub-overview';

const id = '20000000-0000-4000-8000-000000000010';
const otherId = '20000000-0000-4000-8000-000000000011';

describe('Dashboard overview', () => {
  it('uses exact integer arithmetic for bounded bill progress', () => {
    expect(billPaymentPercent('100000', '240000')).toBe(41);
    expect(billPaymentPercent('1', '3')).toBe(33);
    expect(billPaymentPercent('0', '0')).toBe(0);
    expect(billPaymentPercent('300000', '240000')).toBe(100);
    expect(billPaymentPercent('999999999999999998', '999999999999999999')).toBe(99);
  });

  it('shows only caller approvals, confirmations and assigned chores as personal actions', () => {
    const data = dashboardSnapshotSchema.parse({
      current_period: '2026-12',
      workspace_balances: [],
      upcoming_bills: [],
      open_chores: [
        {
          id,
          workspace_id: id,
          workspace_name: 'Flat',
          title: 'Kitchen',
          due_on: '2026-12-31',
          assigned_to_me: true,
        },
        {
          id: otherId,
          workspace_id: id,
          workspace_name: 'Flat',
          title: 'Laundry',
          due_on: '2026-12-31',
          assigned_to_me: false,
        },
      ],
      upcoming_trips: [],
      pending_approvals: [{ revision_id: id, workspace_id: id, workspace_name: 'Flat' }],
      pending_settlements: [
        {
          settlement_id: id,
          workspace_id: otherId,
          workspace_name: 'Trip',
          amount_minor: '1234',
          settled_on: '2026-12-30',
        },
      ],
      active_invitations: [],
      due_expenses: [],
      iou_counts: { pending: 3, active: 2 },
    });
    const actions = dashboardActions(data);
    expect(actions.map((item) => item.kind)).toEqual(['approval', 'settlement', 'chore']);
    expect(actions.map((item) => item.to)).toEqual([
      workspaceTab(id, 'expenses'),
      workspaceTab(otherId, 'balances'),
      workspaceTab(id, 'living'),
    ]);
    expect(actions.some((item) => item.title === 'Laundry')).toBe(false);
    expect(new Set(actions.map((item) => item.id)).size).toBe(actions.length);
  });
});
