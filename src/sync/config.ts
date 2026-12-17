/**
 * Where Dialed saves accounts and journals: a Supabase project.
 *
 * Both values are public by design. They are the project's address and its
 * "publishable" (anon) key, which every copy of the app carries; what each
 * person can read or change is enforced by the database's row-level security
 * (see supabase/schema.sql). Never put the secret / service_role key here.
 *
 * They can be overridden at build time with EXPO_PUBLIC_SUPABASE_URL and
 * EXPO_PUBLIC_SUPABASE_KEY (e.g. to point a test build at another project).
 * If either is empty, accounts are hidden and the app keeps everything on the
 * device only.
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://uojrfqkieihtgncqhaxh.supabase.co';
export const SUPABASE_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_KEY ?? 'sb_publishable_iMuTICgtuUUJAGcDe2Rl6Q_RgohG0H4';

export const cloudEnabled = SUPABASE_URL.length > 0 && SUPABASE_KEY.length > 0;
