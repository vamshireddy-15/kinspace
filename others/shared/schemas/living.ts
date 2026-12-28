import { z } from 'zod';
import {
  idempotencyKeySchema,
  isoDateSchema,
  minorStringSchema,
  splitInputSchema,
  splitMethodSchema,
} from './money';

export const billCadenceSchema = z.enum(['monthly', 'quarterly', 'once']);
export const choreCadenceSchema = z.enum(['daily', 'weekly', 'monthly']);
export const maintenancePrioritySchema = z.enum(['low', 'normal', 'high']);
export const maintenanceStatusSchema = z.enum(['open', 'in_progress', 'resolved']);

export const createBillTemplateSchema = z
  .object({
    title: z.string().trim().min(2).max(80),
    category: z.string().trim().min(1).max(40).default('Utilities'),
    expected_minor: minorStringSchema,
    due_day: z.number().int().min(1).max(28).default(1),
    cadence: billCadenceSchema.default('monthly'),
  })
  .strict();

export const recordBillPaymentSchema = z
  .object({
    bill_template_id: z.uuid(),
    payer_member_id: z.uuid(),
    amount_minor: minorStringSchema,
    billing_period: z.string().regex(/^\d{4}-\d{2}$/),
    paid_on: isoDateSchema.optional(),
    note: z.string().trim().max(200).nullable().optional(),
    split_method: splitMethodSchema.default('equal'),
    splits: z.array(splitInputSchema).min(1).max(50),
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const createChoreSchema = z
  .object({
    title: z.string().trim().min(2).max(80),
    cadence: choreCadenceSchema.default('weekly'),
    rotation_member_ids: z.array(z.uuid()).min(1).max(50),
    first_due_on: isoDateSchema.optional(),
  })
  .strict();

export const completeChoreSchema = z
  .object({
    status: z.enum(['done', 'skipped']).default('done'),
  })
  .strict();

export const addGrocerySchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    quantity: z.string().trim().max(40).nullable().optional(),
  })
  .strict();

export const toggleGrocerySchema = z.object({ bought: z.boolean() }).strict();

export const convertGroceriesSchema = z
  .object({
    item_ids: z.array(z.uuid()).min(1).max(100),
    payer_member_id: z.uuid(),
    total_minor: minorStringSchema,
    split_method: splitMethodSchema.default('equal'),
    splits: z.array(splitInputSchema).min(1).max(50),
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const createMaintenanceSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    description: z.string().trim().max(300).nullable().optional(),
    priority: maintenancePrioritySchema.default('normal'),
  })
  .strict();

export const updateMaintenanceStatusSchema = z.object({ status: maintenanceStatusSchema }).strict();

export const convertMaintenanceSchema = z
  .object({
    payer_member_id: z.uuid(),
    total_minor: minorStringSchema,
    split_method: splitMethodSchema.default('equal'),
    splits: z.array(splitInputSchema).min(1).max(50),
    idempotency_key: idempotencyKeySchema,
  })
  .strict();

export const livingSnapshotSchema = z.object({
  bills: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      category: z.string(),
      expected_minor: minorStringSchema,
      due_day: z.number().int(),
      cadence: billCadenceSchema,
      active: z.boolean(),
    }),
  ),
  bill_payments: z.array(
    z.object({
      id: z.uuid(),
      bill_template_id: z.uuid(),
      payer_member_id: z.uuid(),
      amount_minor: minorStringSchema,
      paid_on: z.string(),
      billing_period: z.string(),
      linked_expense_id: z.uuid(),
    }),
  ),
  chores: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      cadence: choreCadenceSchema,
      rotation_member_ids: z.array(z.uuid()),
      active: z.boolean(),
    }),
  ),
  chore_occurrences: z.array(
    z.object({
      id: z.uuid(),
      chore_template_id: z.uuid(),
      assigned_member_id: z.uuid(),
      due_on: z.string(),
      status: z.enum(['open', 'done', 'skipped']),
    }),
  ),
  groceries: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      quantity: z.string().nullable(),
      status: z.enum(['needed', 'bought', 'converted']),
      converted_expense_id: z.uuid().nullable(),
    }),
  ),
  maintenance: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      description: z.string().nullable(),
      priority: maintenancePrioritySchema,
      status: maintenanceStatusSchema,
      converted_expense_id: z.uuid().nullable(),
      created_at: z.string(),
    }),
  ),
});

export type LivingSnapshot = z.infer<typeof livingSnapshotSchema>;
