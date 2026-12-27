import { z } from 'zod';
import {
  idempotencyKeySchema,
  isoDateSchema,
  minorStringSchema,
  settlementMethodSchema,
  settlementStatusSchema,
} from './money';

export const iouDirectionSchema = z.enum(['lent', 'borrowed']);
export const iouStatusSchema = z.enum(['pending', 'active', 'rejected', 'cancelled', 'settled']);

export const createIouSchema = z
  .object({
    direction: iouDirectionSchema,
    principal_minor: minorStringSchema,
    title: z.string().trim().min(2).max(100),
    note: z
      .string()
      .trim()
      .max(280)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable()
      .optional(),
    due_on: isoDateSchema.nullable().optional(),
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const claimIouSchema = z
  .object({
    token: z.string().trim().min(32).max(128),
  })
  .strict();

export const iouActionSchema = z
  .object({
    action: z.enum(['cancel', 'reject']),
  })
  .strict();

export const recordRepaymentSchema = z
  .object({
    amount_minor: minorStringSchema,
    method: settlementMethodSchema.default('upi'),
    paid_on: isoDateSchema.optional(),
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

export const respondRepaymentSchema = z
  .object({
    action: z.enum(['confirm', 'reject', 'cancel']),
  })
  .strict();

export const iouRepaymentViewSchema = z.object({
  id: z.uuid(),
  iou_id: z.uuid(),
  payer_id: z.uuid(),
  recipient_id: z.uuid(),
  amount_minor: minorStringSchema,
  method: settlementMethodSchema,
  paid_on: z.string(),
  note: z.string().nullable(),
  status: settlementStatusSchema,
  created_at: z.string(),
});

export const iouEventViewSchema = z.object({
  id: z.uuid(),
  actor_id: z.uuid(),
  event_type: z.string(),
  note: z.string().nullable(),
  created_at: z.string(),
});

export const iouViewSchema = z.object({
  id: z.uuid(),
  lender_id: z.uuid().nullable(),
  borrower_id: z.uuid().nullable(),
  created_by: z.uuid(),
  principal_minor: minorStringSchema,
  confirmed_repaid_minor: minorStringSchema,
  remaining_minor: minorStringSchema,
  currency: z.literal('INR'),
  title: z.string(),
  note: z.string().nullable(),
  due_on: z.string().nullable(),
  status: iouStatusSchema,
  caller_role: z.enum(['lender', 'borrower']),
  created_at: z.string(),
  repayments: z.array(iouRepaymentViewSchema),
  events: z.array(iouEventViewSchema),
});

export type IouView = z.infer<typeof iouViewSchema>;
export type IouRepaymentView = z.infer<typeof iouRepaymentViewSchema>;

export const PENDING_IOU_INVITE_KEY = 'kinspace.pendingIouInvite';

export function safeIouInvitePath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^\/ious\/invite\/[A-Za-z0-9_-]{32,128}$/.test(trimmed)) return null;
  return trimmed;
}
