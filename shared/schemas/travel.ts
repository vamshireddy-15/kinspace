import { z } from 'zod';
import { isoDateSchema, minorStringSchema } from './money';

export const travelCategories = [
  'Transport',
  'Accommodation',
  'Food',
  'Activities',
  'Shopping',
  'Misc',
] as const;

export const travelCategorySchema = z.enum(travelCategories);
export const tripLifecycleSchema = z.enum([
  'planning',
  'upcoming',
  'in_progress',
  'completed',
  'archived',
]);
export const editableTripLifecycleSchema = z.enum([
  'planning',
  'upcoming',
  'in_progress',
  'completed',
]);
export const placeCategorySchema = z.enum([
  'stay',
  'food',
  'sight',
  'activity',
  'transport',
  'other',
]);
export const placeStatusSchema = z.enum(['suggested', 'shortlisted', 'selected', 'archived']);
export const itineraryItemStatusSchema = z.enum(['planned', 'completed', 'skipped']);

const safeHttpUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^https?:\/\//i.test(v), 'Use an http:// or https:// link.')
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

const timeSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{2}:\d{2}(:\d{2})?$/.test(v), 'Use HH:MM format.')
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

export const upsertTripDetailsSchema = z
  .object({
    origin: z
      .string()
      .trim()
      .max(80)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
    destinations: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
    start_date: isoDateSchema.nullable().optional(),
    end_date: isoDateSchema.nullable().optional(),
    lifecycle: editableTripLifecycleSchema.default('planning'),
    budget_minor: minorStringSchema.default('0'),
    category_budgets: z
      .partialRecord(travelCategorySchema, minorStringSchema)
      .optional()
      .default({}),
  })
  .strict();

export const addTripPlaceSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    city: z
      .string()
      .trim()
      .max(80)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
    category: placeCategorySchema.default('sight'),
    link_url: safeHttpUrlSchema,
    note: z
      .string()
      .trim()
      .max(300)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
    estimated_minor: minorStringSchema.nullable().optional(),
  })
  .strict();

export const setPlaceStatusSchema = z.object({ status: placeStatusSchema }).strict();

export const addItineraryDaySchema = z
  .object({
    day_number: z.number().int().min(1).max(90),
    day_date: isoDateSchema.nullable().optional(),
    city: z
      .string()
      .trim()
      .max(80)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
    title: z.string().trim().min(2).max(80),
  })
  .strict();

export const addItineraryItemSchema = z
  .object({
    day_id: z.uuid(),
    place_id: z.uuid().nullable().optional(),
    title: z.string().trim().min(2).max(100),
    start_time: timeSchema,
    end_time: timeSchema,
    note: z
      .string()
      .trim()
      .max(300)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
    link_url: safeHttpUrlSchema,
  })
  .strict();

export const updateItineraryItemSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    start_time: timeSchema,
    end_time: timeSchema,
    note: z
      .string()
      .trim()
      .max(300)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
    status: itineraryItemStatusSchema,
  })
  .strict();

export const reorderItineraryItemSchema = z
  .object({
    direction: z.enum(['up', 'down']),
  })
  .strict();

export const addChecklistItemSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    scope: z.enum(['group', 'personal']).default('group'),
    category: z.string().trim().min(1).max(40).default('Packing'),
    assigned_member_id: z.uuid().nullable().optional(),
  })
  .strict();

export const toggleChecklistItemSchema = z.object({ done: z.boolean() }).strict();

export const addPersonalExpenseSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    category: travelCategorySchema.default('Misc'),
    amount_minor: minorStringSchema,
    spent_on: isoDateSchema.optional(),
    note: z
      .string()
      .trim()
      .max(280)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
  })
  .strict();

export const travelSnapshotSchema = z.object({
  details: z
    .object({
      origin: z.string().nullable(),
      destinations: z.array(z.string()),
      start_date: z.string().nullable(),
      end_date: z.string().nullable(),
      lifecycle: tripLifecycleSchema,
      budget_minor: minorStringSchema,
      category_budgets: z.record(z.string(), minorStringSchema),
    })
    .nullable(),
  places: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      city: z.string().nullable(),
      category: placeCategorySchema,
      link_url: z.string().nullable(),
      note: z.string().nullable(),
      estimated_minor: minorStringSchema.nullable(),
      status: placeStatusSchema,
      created_by: z.uuid(),
      vote_count: z.number().int(),
      caller_voted: z.boolean(),
    }),
  ),
  days: z.array(
    z.object({
      id: z.uuid(),
      day_number: z.number().int(),
      day_date: z.string().nullable(),
      city: z.string().nullable(),
      title: z.string(),
    }),
  ),
  items: z.array(
    z.object({
      id: z.uuid(),
      day_id: z.uuid(),
      place_id: z.uuid().nullable(),
      title: z.string(),
      start_time: z.string().nullable(),
      end_time: z.string().nullable(),
      note: z.string().nullable(),
      link_url: z.string().nullable(),
      position: z.number().int(),
      status: itineraryItemStatusSchema,
    }),
  ),
  checklists: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      scope: z.enum(['group', 'personal']),
      owner_user_id: z.uuid(),
      assigned_member_id: z.uuid().nullable(),
      category: z.string(),
      done: z.boolean(),
    }),
  ),
  personal_expenses: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      category: travelCategorySchema,
      amount_minor: minorStringSchema,
      spent_on: z.string(),
      note: z.string().nullable(),
    }),
  ),
  summary: z.object({
    shared_actual_minor: minorStringSchema,
    shared_by_category: z.record(z.string(), minorStringSchema),
    personal_total_minor: minorStringSchema,
    budget_minor: minorStringSchema,
    planned_places_minor: minorStringSchema,
  }),
});

export type TravelSnapshot = z.infer<typeof travelSnapshotSchema>;
export type TravelCategory = (typeof travelCategories)[number];
