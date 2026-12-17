import { createClient } from "@supabase/supabase-js";

const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
// Accept the address pasted with a trailing slash or the /rest/v1 part from the dashboard.
const url = rawUrl?.trim().replace(/\/rest\/v1\/?$/, "").replace(/\/+$/, "");
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

/** Null when the site was built without Supabase settings. The app then works as guest-only. */
export const supabase = url && key ? createClient(url, key) : null;

/** Names of the settings this build is missing (names only, never values). */
export const missingSettings: string[] = [!url && "VITE_SUPABASE_URL", !key && "VITE_SUPABASE_ANON_KEY"].filter(
  (x): x is string => Boolean(x),
);
