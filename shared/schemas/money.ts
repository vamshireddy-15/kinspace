import { z } from 'zod';

export const splitMethodSchema = z.enum(['equal', 'exact', 'percentage', 'shares']);
export const settlementMethodSchema = z.enum(['upi', 'bank', 'cash', 'other']);
export const settlementStatusSchema = z.enum([
  'pending',
  'confirmed',
  'rejected',
  'cancelled',
  'recorded_manual',
]);
export const settlementEntryModeSchema = z.enum(['bilateral', 'guest_manual']);
export const revisionStatusSchema = z.enum([
  'effective',
  'pending_approval',
  'rejected',
  'superseded',
]);

export type SplitMethod = z.infer<typeof splitMethodSchema>;
export type SettlementMethod = z.infer<typeof settlementMethodSchema>;

/** Decimal integer string representing INR paise (never floats). */
export const minorStringSchema = z.string().regex(/^\d{1,16}$/);
export const signedMinorStringSchema = z.string().regex(/^-?\d{1,16}$/);
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const idempotencyKeySchema = z.string().trim().min(8).max(100);

export const payerInputSchema = z
  .object({
    member_id: z.uuid(),
    paid_minor: minorStringSchema,
  })
  .strict();

export const splitInputSchema = z
  .object({
    member_id: z.uuid(),
    /** Used when method is 'exact' (paise string), 'percentage' (basis points), or 'shares' (positive int). */
    value: z.string().trim().max(20).optional(),
  })
  .strict();

export const expensePayloadSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    category: z.string().trim().min(1).max(40).default('General'),
    total_minor: minorStringSchema,
    occurred_on: isoDateSchema.optional(),
    due_on: isoDateSchema.nullable().optional(),
    note: z
      .string()
      .trim()
      .max(280)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable()
      .optional(),
    split_method: splitMethodSchema,
    payers: z.array(payerInputSchema).min(1).max(50),
    splits: z.array(splitInputSchema).min(1).max(50),
  })
  .strict();

export const createExpenseSchema = expensePayloadSchema
  .extend({
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const respondRevisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
  })
  .strict();

export const recordSettlementSchema = z
  .object({
    to_member_id: z.uuid(),
    amount_minor: minorStringSchema,
    method: settlementMethodSchema.default('upi'),
    settled_on: isoDateSchema.optional(),
    note: z
      .string()
      .trim()
      .max(200)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable()
      .optional(),
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const recordGuestSettlementSchema = z
  .object({
    from_member_id: z.uuid(),
    to_member_id: z.uuid(),
    amount_minor: minorStringSchema,
    method: settlementMethodSchema.default('upi'),
    settled_on: isoDateSchema.optional(),
    note: z
      .string()
      .trim()
      .max(200)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable()
      .optional(),
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const respondSettlementSchema = z
  .object({
    action: z.enum(['confirm', 'reject', 'cancel']),
  })
  .strict();

export const openDisputeSchema = z
  .object({
    reason: z.string().trim().min(3).max(280),
  })
  .strict();

export const resolveDisputeSchema = z
  .object({
    resolution_note: z.string().trim().min(1).max(280),
  })
  .strict();

export const expensePayerViewSchema = z.object({
  member_id: z.uuid(),
  paid_minor: minorStringSchema,
});

export const expenseSplitViewSchema = z.object({
  member_id: z.uuid(),
  owed_minor: minorStringSchema,
  weight_value: z.number().int().nullable(),
});

export const revisionApprovalViewSchema = z.object({
  member_id: z.uuid(),
  decision: z.enum(['pending', 'approved', 'rejected']),
  decided_at: z.string().nullable(),
});

export const expenseRevisionViewSchema = z.object({
  id: z.uuid(),
  revision_number: z.number().int(),
  total_minor: minorStringSchema,
  currency: z.literal('INR'),
  title: z.string(),
  category: z.string(),
  occurred_on: z.string(),
  due_on: z.string().nullable().optional(),
  note: z.string().nullable(),
  split_method: splitMethodSchema,
  status: revisionStatusSchema,
  created_by: z.uuid(),
  created_at: z.string(),
  payers: z.array(expensePayerViewSchema),
  splits: z.array(expenseSplitViewSchema),
  approvals: z.array(revisionApprovalViewSchema),
});

export const disputeViewSchema = z.object({
  id: z.uuid(),
  expense_id: z.uuid(),
  opened_by: z.uuid(),
  reason: z.string(),
  status: z.enum(['open', 'resolved']),
  resolution_note: z.string().nullable(),
  resolved_at: z.string().nullable(),
  created_at: z.string(),
});

export const expenseViewSchema = z.object({
  id: z.uuid(),
  workspace_id: z.uuid(),
  current_revision_id: z.uuid().nullable(),
  status: z.enum(['active', 'voided']),
  created_at: z.string(),
  revisions: z.array(expenseRevisionViewSchema),
  disputes: z.array(disputeViewSchema),
});

export const settlementViewSchema = z.object({
  id: z.uuid(),
  workspace_id: z.uuid(),
  from_member_id: z.uuid(),
  to_member_id: z.uuid(),
  amount_minor: minorStringSchema,
  currency: z.literal('INR'),
  method: settlementMethodSchema,
  settled_on: z.string(),
  note: z.string().nullable(),
  status: settlementStatusSchema,
  entry_mode: settlementEntryModeSchema.default('bilateral'),
  created_by: z.uuid().optional(),
  created_at: z.string(),
});

export const balancesViewSchema = z.object({
  currency: z.literal('INR'),
  members: z.array(
    z.object({
      member_id: z.uuid(),
      net_minor: signedMinorStringSchema,
    }),
  ),
  suggestions: z.array(
    z.object({
      from_member_id: z.uuid(),
      to_member_id: z.uuid(),
      amount_minor: minorStringSchema,
    }),
  ),
});

export type ExpenseView = z.infer<typeof expenseViewSchema>;
export type SettlementView = z.infer<typeof settlementViewSchema>;
export type BalancesView = z.infer<typeof balancesViewSchema>;
