import { z } from 'zod';

export const authConfigSchema = z.object({
  url: z.string().regex(/^https:\/\/[a-z0-9]+\.supabase\.co$/),
  key: z.string().regex(/^sb_publishable_[A-Za-z0-9_-]+$/),
});

export const profileSchema = z.object({
  id: z.uuid(),
  display_name: z.string().nullable(),
  created_at: z.string(),
});

export const profileResponseSchema = z.object({
  data: profileSchema,
  created: z.boolean(),
});

export const displayNameSchema = z
  .object({
    display_name: z.string().trim().min(1).max(60),
  })
  .strict();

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

export function googleOnly(settings: unknown): boolean {
  const parsed = z
    .object({
      external: z.record(z.string(), z.boolean()),
      disable_signup: z.boolean(),
      saml_enabled: z.boolean().optional(),
      passkeys_enabled: z.boolean().optional(),
    })
    .safeParse(settings);
  if (!parsed.success) return false;
  const { external, disable_signup, saml_enabled, passkeys_enabled } = parsed.data;
  return (
    external.google === true &&
    external.email === false &&
    external.phone === false &&
    Object.entries(external).every(([provider, enabled]) => provider === 'google' || !enabled) &&
    !disable_signup &&
    !saml_enabled &&
    !passkeys_enabled
  );
}
