import { createClient } from "@supabase/supabase-js";

export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

export async function getAuthUser(request: Request) {
  const keyPrefix = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").slice(0, 10);
  const authHeader = request.headers.get("authorization");

  if (!authHeader?.startsWith("Bearer ")) {
    console.error("[getAuthUser] Missing Bearer header. Key prefix:", keyPrefix);
    return null;
  }

  const token = authHeader.slice(7);
  if (!token || token === "undefined") {
    console.error("[getAuthUser] Empty token. Key prefix:", keyPrefix);
    return null;
  }

  const {
    data: { user },
    error: authError,
  } = await supabaseAdmin.auth.getUser(token);

  if (authError || !user) {
    console.error(
      "[getAuthUser] auth.getUser error:",
      authError?.message,
      "| Key prefix:",
      keyPrefix
    );
    return null;
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    console.error(
      "[getAuthUser] profile lookup error:",
      profileError?.message,
      "| Key prefix:",
      keyPrefix
    );
    return null;
  }

  return { user, profile };
}