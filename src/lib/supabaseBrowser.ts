import { createClient } from '@supabase/supabase-js'

// MVP: keep client untyped to avoid 'never' inference when generated Database types are missing tables.
let client: ReturnType<typeof createClient<any>> | null = null

export function supabaseBrowser() {
  if (client) return client
  client = createClient<any>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
  return client
}
