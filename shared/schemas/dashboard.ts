import { z } from 'zod';
import { signedMinorStringSchema, minorStringSchema } from './money';

export const dashboardSnapshotSchema = z.object({
  current_period: z.string(),
  workspace_balances: z.array(
    z.object({
      workspace_id: z.uuid(),
      workspace_name: z.string(),
      workspace_type: z.enum(['household', 'trip']),
      net_minor: signedMinorStringSchema,
    }),
  ),
  upcoming_bills: z.array(
    z.object({
      id: z.uuid(),
      workspace_id: z.uuid(),
      workspace_name: z.string(),
      title: z.string(),
      due_day: z.number().int(),
      expected_minor: minorStringSchema,
      paid_minor: minorStringSchema,
      outstanding_minor: minorStringSchema,
      status: z.enum(['unpaid', 'partial', 'paid', 'overpaid']),
    }),
  ),
  open_chores: z.array(
    z.object({
      id: z.uuid(),
      workspace_id: z.uuid(),
      workspace_name: z.string(),
      title: z.string(),
      due_on: z.string(),
      assigned_to_me: z.boolean(),
    }),
  ),
  upcoming_trips: z.array(
    z.object({
      workspace_id: z.uuid(),
      workspace_name: z.string(),
      origin: z.string().nullable(),
      destinations: z.array(z.string()),
      start_date: z.string().nullable(),
      end_date: z.string().nullable(),
      lifecycle: z.string(),
    }),
  ),
  pending_approvals: z.array(
    z.object({
      revision_id: z.uuid(),
      workspace_id: z.uuid(),
      workspace_name: z.string(),
    }),
  ),
  pending_settlements: z.array(
    z.object({
      settlement_id: z.uuid(),
      workspace_id: z.uuid(),
      workspace_name: z.string(),
      amount_minor: minorStringSchema,
      settled_on: z.string(),
    }),
  ),
  active_invitations: z.array(
    z.object({
      id: z.uuid(),
      workspace_id: z.uuid(),
      workspace_name: z.string(),
      label: z.string().nullable(),
      expires_at: z.string(),
      uses_count: z.number().int(),
      max_uses: z.number().int(),
    }),
  ),
  due_expenses: z.array(
    z.object({
      expense_id: z.uuid(),
      workspace_id: z.uuid(),
      workspace_name: z.string(),
      title: z.string(),
      due_on: z.string(),
      total_minor: minorStringSchema,
    }),
  ),
  iou_counts: z.object({
    pending: z.number().int(),
    active: z.number().int(),
  }),
  unread_messages_count: z.number().int().default(0),
  open_polls_count: z.number().int().default(0),
});

export type DashboardSnapshot = z.infer<typeof dashboardSnapshotSchema>;

export const guestClaimPreviewSchema = z.object({
  workspace_name: z.string(),
  workspace_type: z.enum(['household', 'trip']),
  guest_display_name: z.string(),
  expense_count: z.number().int(),
  settlement_count: z.number().int(),
  expires_at: z.string(),
});

export type GuestClaimPreview = z.infer<typeof guestClaimPreviewSchema>;
