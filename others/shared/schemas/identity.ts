import { z } from 'zod';
import { avatarColors } from './avatar';

export const authConfigSchema = z.object({
  url: z.string().regex(/^https:\/\/[a-z0-9]+\.supabase\.co$/),
  key: z.string().regex(/^sb_publishable_[A-Za-z0-9_-]+$/),
});

export const profileSchema = z.object({
  id: z.uuid(),
  display_name: z.string().nullable(),
  preferred_timezone: z.string().default('Asia/Kolkata'),
  bio: z.string().default(''),
  avatar_color: z.enum(avatarColors).default('forest'),
  deleted_at: z.string().nullable().default(null),
  created_at: z.string(),
});

export const profileResponseSchema = z.object({
  data: profileSchema,
  created: z.boolean(),
});

export const displayNameSchema = z
  .object({
    display_name: z.string().trim().min(1).max(60).optional(),
    preferred_timezone: z.string().trim().min(1).max(60).optional(),
    bio: z.string().trim().max(160).optional(),
    avatar_color: z.enum(avatarColors).optional(),
  })
  .strict()
  .refine(
    (v) => Object.values(v).some((value) => value !== undefined),
    'Provide at least one field to update.',
  );

export const deletionCheckSchema = z.object({
  owned_workspaces_count: z.number().int(),
  open_ious_count: z.number().int(),
  pending_settlements_count: z.number().int(),
  pending_approvals_count: z.number().int(),
  can_delete: z.boolean(),
});

export const deleteAccountSchema = z
  .object({
    confirm_phrase: z.literal('DELETE MY ACCOUNT'),
    reason: z
      .string()
      .trim()
      .max(200)
      .transform((v) => (v.length === 0 ? null : v))
      .nullable()
      .optional(),
  })
  .strict();

export type ProfilePreferences = z.infer<typeof displayNameSchema>;
export type DeletionCheck = z.infer<typeof deletionCheckSchema>;

export type Profile = z.infer<typeof profileSchema>;

export const developmentOrigin = 'http://127.0.0.1:5173';
export const developmentCallback = developmentOrigin + '/auth/callback';

const previewOriginSchema = z
  .string()
  .regex(
    /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i,
  );

export function resolveAuthCallback(configuredOrigin?: string): string | null {
  const raw = configuredOrigin?.trim();
  if (!raw) return developmentCallback;
  if (raw === developmentOrigin) return developmentCallback;
  const parsed = previewOriginSchema.safeParse(raw);
  if (!parsed.success) return null;
  try {
    const url = new URL(parsed.data);
    if (url.origin !== parsed.data) return null;
    return url.origin + '/auth/callback';
  } catch {
    return null;
  }
}

export type AuthMethods = { google: boolean; email: boolean; signup: boolean };
export const unavailableAuthMethods: AuthMethods = { google: false, email: false, signup: false };

export function availableAuthMethods(settings: unknown): AuthMethods {
  const parsed = z
    .object({
      external: z.record(z.string(), z.boolean()),
      disable_signup: z.boolean(),
      saml_enabled: z.boolean().optional(),
      passkeys_enabled: z.boolean().optional(),
    })
    .safeParse(settings);
  if (!parsed.success) return unavailableAuthMethods;
  const { external, disable_signup, saml_enabled, passkeys_enabled } = parsed.data;
  if (
    saml_enabled ||
    passkeys_enabled ||
    Object.entries(external).some(
      ([provider, enabled]) => enabled && provider !== 'google' && provider !== 'email',
    )
  )
    return unavailableAuthMethods;
  return {
    google: external.google === true,
    email: external.email === true,
    signup: !disable_signup,
  };
}

export const newPasswordMinLength = 10;
