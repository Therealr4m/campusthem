import { createClient } from
  "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL =
  "https://uitrvswatrngftoxnvtg.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_0ybIvZx1wynGEhs4qMYZYQ_e2CNRR3i";

export const supabase = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      storage: window.sessionStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

