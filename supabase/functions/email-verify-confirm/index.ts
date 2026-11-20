// ═══════════════════════════════════════════════════════════
// supabase/functions/email-verify-confirm/index.ts
//
// Reçoit { token } (lien /?verify=<jeton> du mail, 2026-11-20), le hache en SHA-256 et appelle
// confirm_email_verify : students.email_verified_at posé, jonction de classe en attente exécutée.
// Le lien s'ouvre souvent dans un autre navigateur que l'appli : aucune session n'est exigée,
// le jeton est la preuve.
//
// Réponses : 200 { ok:true, name, joined, join_error, already? } ou 200 { ok:false, error }
// avec error parmi invalid, expired, no_row.
// Env vars : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (auto).
// ═══════════════════════════════════════════════════════════

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    const token: string = ((body && body.token) || "").trim();
    if (!/^[0-9a-f]{64}$/.test(token)) return json({ ok: false, error: "invalid" });

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data, error } = await admin.rpc("confirm_email_verify", { p_token_hash: await sha256Hex(token) });
    if (error) {
      console.error("[email-verify-confirm] rpc error:", error.message);
      return json({ ok: false, error: "internal" }, 500);
    }
    if (!data || !data.ok) {
      console.log("[email-verify-confirm] refused:", data && data.error);
      return json({ ok: false, error: (data && data.error) || "invalid" });
    }
    console.log("[email-verify-confirm] confirmed", data.already ? "(already)" : "", "joined:", data.joined || "-", "join_error:", data.join_error || "-");
    return json(data);
  } catch (err: any) {
    console.error("[email-verify-confirm] error:", err && err.message);
    return json({ ok: false, error: "internal" }, 500);
  }
});
