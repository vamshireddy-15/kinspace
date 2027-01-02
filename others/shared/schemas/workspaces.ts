import { z } from 'zod';
import { workspaceAccentSchema } from './workspace-appearance';

export const workspaceTypeSchema = z.enum(['household', 'trip']);
export const workspaceStatusSchema = z.enum(['active', 'archived']);
export const workspaceRoleSchema = z.enum(['owner', 'admin', 'member', 'guest']);
export const memberStatusSchema = z.enum(['active', 'left', 'removed', 'archived']);
export const participantKindSchema = z.enum(['member', 'guest']);

export type WorkspaceType = z.infer<typeof workspaceTypeSchema>;
export type WorkspaceStatus = z.infer<typeof workspaceStatusSchema>;
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>;

export const commonTimezones = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Los_Angeles',
  'Australia/Sydney',
] as const;

export const workspaceNameSchema = z.string().trim().min(2).max(80);
export const workspaceDescriptionSchema = z.string().trim().min(1).max(240).nullable().optional();
export const workspaceTimezoneSchema = z.string().trim().min(1).max(64);

export const createWorkspaceSchema = z
  .object({
    name: workspaceNameSchema,
    type: workspaceTypeSchema,
    description: z
      .string()
      .trim()
      .max(240)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable()
      .optional(),
    timezone: workspaceTimezoneSchema.default('Asia/Kolkata'),
  })
  .strict();

export const updateWorkspaceSchema = z
  .object({
    name: workspaceNameSchema,
    description: z
      .string()
      .trim()
      .max(240)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable()
      .optional(),
    timezone: workspaceTimezoneSchema,
  })
  .strict();

export const createInvitationSchema = z
  .object({
    label: z
      .string()
      .trim()
      .max(60)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable()
      .optional(),
    expires_in_hours: z.number().int().min(1).max(720).default(168),
    max_uses: z.number().int().min(1).max(100).default(10),
  })
  .strict();

export const joinWorkspaceSchema = z.union([
  z.object({ token: z.string().trim().min(32).max(128) }).strict(),
  z.object({ code: z.string().trim().min(6).max(24) }).strict(),
]);

export const updateMemberRoleSchema = z
  .object({
    role: z.enum(['admin', 'member']),
  })
  .strict();

export const transferOwnershipSchema = z
  .object({
    new_owner_member_id: z.uuid(),
  })
  .strict();

export const workspaceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  type: workspaceTypeSchema,
  description: z.string().nullable(),
  currency: z.literal('INR'),
  timezone: z.string(),
  status: workspaceStatusSchema,
  accent_color: workspaceAccentSchema.optional(),
  created_by: z.uuid(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const workspaceSummarySchema = workspaceSchema.extend({
  role: workspaceRoleSchema,
  member_count: z.number().int().min(1),
});

export const workspaceMemberSchema = z.object({
  id: z.uuid(),
  workspace_id: z.uuid(),
  user_id: z.uuid().nullable(),
  role: workspaceRoleSchema,
  status: memberStatusSchema,
  participant_kind: participantKindSchema.default('member'),
  display_name_snapshot: z.string().nullable(),
  joined_at: z.string(),
  left_at: z.string().nullable(),
});

export const guestNameSchema = z
  .object({
    display_name: z.string().trim().min(1).max(60),
  })
  .strict();

export const workspaceInvitationSchema = z.object({
  id: z.uuid(),
  workspace_id: z.uuid(),
  code_hint: z.string(),
  label: z.string().nullable(),
  max_uses: z.number().int(),
  uses_count: z.number().int(),
  expires_at: z.string(),
  revoked_at: z.string().nullable().optional(),
  created_at: z.string(),
});

export const createdInvitationSchema = workspaceInvitationSchema.extend({
  token: z.string(),
  code: z.string(),
  invite_path: z.string(),
});

export const joinResultSchema = z.object({
  workspace_id: z.uuid(),
  workspace_name: z.string(),
  workspace_type: workspaceTypeSchema,
  role: workspaceRoleSchema,
});

export type WorkspaceSummary = z.infer<typeof workspaceSummarySchema>;
export type WorkspaceMember = z.infer<typeof workspaceMemberSchema>;
export type WorkspaceInvitation = z.infer<typeof workspaceInvitationSchema>;
export type CreatedInvitation = z.infer<typeof createdInvitationSchema>;
export type JoinResult = z.infer<typeof joinResultSchema>;

/** Unambiguous Crockford-style alphabet (omits I, L, O, U, 0, 1). */
export const JOIN_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Strip spaces/hyphens and uppercase for canonical hashing. */
export function normalizeJoinCode(raw: string): string | null {
  const cleaned = raw.replace(/[\s-]+/g, '').toUpperCase();
  if (cleaned.length !== 8) return null;
  for (const ch of cleaned) {
    if (!JOIN_CODE_ALPHABET.includes(ch)) return null;
  }
  return cleaned;
}

export function formatJoinCode(normalized: string): string {
  return normalized.length === 8 ? `${normalized.slice(0, 4)}-${normalized.slice(4)}` : normalized;
}

/** Validate internal post-login redirect paths strictly to /join/:token only (no open redirects). */
export function safeJoinPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^\/join\/[A-Za-z0-9_-]{32,128}$/.test(trimmed)) return null;
  return trimmed;
}

export const PENDING_JOIN_KEY = 'kinspace.pendingJoin';

export function labelForWorkspaceType(type: WorkspaceType): string {
  return type === 'household' ? 'Shared living' : 'Group travel';
}

export function labelForRole(role: WorkspaceRole): string {
  return role === 'owner'
    ? 'Owner'
    : role === 'admin'
      ? 'Admin'
      : role === 'guest'
        ? 'Guest'
        : 'Member';
}
