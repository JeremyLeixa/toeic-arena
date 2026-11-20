// ═══════════════════════════════════════════════════════════
// supabase/functions/email-verify-request/index.ts
//
// Envoie le lien de confirmation d'adresse e-mail au compte de la SESSION (2026-11-20).
// Aucun paramètre : l'adresse est celle du compte Auth, lue côté serveur.
//   1. Authorization: Bearer <JWT de l'élève> → auth.getUser
//   2. Tire un jeton (32 octets), n'en stocke que le SHA-256 (_issue_email_verify_token,
//      qui applique aussi les limites : 1 mail par minute, 5 par 24 h)
//   3. Envoie le mail Verse Arena via Resend, lien https://<APP_URL>/?verify=<jeton>
//
// Réponses : 200 { ok:true } ou 200 { ok:false, error } avec error parmi
// already_verified, too_soon, too_many, legacy_account, no_row ; 401 sans session.
// Pourquoi maison et pas « Confirm email » de Supabase : voir la migration
// 2026-11-20_account_first_lot2_email_verify.sql.
//
// Env vars : SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (auto), RESEND_API_KEY, APP_URL,
// RESEND_FROM (optionnel).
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

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

async function sendVerifyEmail(email: string, name: string, url: string, apiKey: string, fromAddr: string): Promise<void> {
  const safeUrl = escapeHtml(url);
  const safeName = escapeHtml(name || "");
  const html = `<!DOCTYPE html>
<html><body style="margin:0;padding:0;background:#0f0c08;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:520px;margin:32px auto;padding:32px 24px;background:#1a1610;border-radius:16px;border:1px solid rgba(180,140,80,0.15);">
    <h1 style="font-family:'Cinzel',serif;color:#f0c850;font-weight:800;font-size:24px;margin:0 0 20px;letter-spacing:1px;text-align:center;">VERSE ARENA</h1>
    <h2 style="color:#ede4d4;font-size:18px;font-weight:700;margin:0 0 12px;">Confirme ton adresse e-mail</h2>
    <p style="color:#8a7e6a;font-size:14px;line-height:1.6;margin:0 0 20px;">${safeName ? safeName + ", ton" : "Ton"} compte Verse Arena est créé et ton résultat est enregistré. Clique sur le bouton pour confirmer que cette adresse est bien la tienne (lien valable 24 heures).</p>
    <div style="text-align:center;margin:28px 0;">
      <a href="${safeUrl}" style="display:inline-block;padding:14px 28px;background:linear-gradient(135deg,#f0c850,#d4943a);color:#1a1610;text-decoration:none;font-weight:700;border-radius:10px;font-size:14px;">Confirmer mon adresse</a>
    </div>
    <p style="color:#5a5040;font-size:12px;line-height:1.5;margin:0 0 8px;">Si le bouton ne fonctionne pas, copie-colle ce lien dans ton navigateur :</p>
    <p style="color:#8a7e6a;font-size:11px;word-break:break-all;margin:0 0 24px;background:#28221a;padding:10px;border-radius:6px;">${safeUrl}</p>
    <hr style="border:none;border-top:1px solid rgba(180,140,80,0.1);margin:24px 0;"/>
    <p style="color:#5a5040;font-size:11px;line-height:1.5;margin:0;">Tu n'as pas créé de compte Verse Arena ? Ignore ce mail : sans clic, l'adresse ne sera pas confirmée.</p>
  </div>
</body></html>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: fromAddr, to: [email], subject: "Confirme ton adresse e-mail Verse Arena", html }),
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`Resend API error ${res.status}: ${errBody}`);
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!jwt) return json({ ok: false, error: "no_session" }, 401);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: ud, error: uErr } = await admin.auth.getUser(jwt);
    if (uErr || !ud || !ud.user) {
      console.warn("[email-verify-request] no user for this token:", uErr && uErr.message);
      return json({ ok: false, error: "no_session" }, 401);
    }

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) {
      console.error("[email-verify-request] RESEND_API_KEY not set");
      return json({ ok: false, error: "mail_unavailable" }, 500);
    }

    // Le jeton en clair ne quitte cette fonction que dans le mail : la base n'en garde que le hachage.
    const token = randomToken();
    const { data, error: rErr } = await admin.rpc("_issue_email_verify_token", {
      p_uid: ud.user.id,
      p_token_hash: await sha256Hex(token),
    });
    if (rErr) {
      console.error("[email-verify-request] rpc error:", rErr.message);
      return json({ ok: false, error: "internal" }, 500);
    }
    if (!data || !data.ok) {
      console.log("[email-verify-request] refused:", data && data.error);
      return json({ ok: false, error: (data && data.error) || "internal" });
    }

    const appUrl = Deno.env.get("APP_URL") || "https://app.verse-arena.fr";
    const fromAddr = Deno.env.get("RESEND_FROM") || "Verse Arena <onboarding@resend.dev>";
    await sendVerifyEmail(data.email, data.name, `${appUrl}/?verify=${encodeURIComponent(token)}`, resendKey, fromAddr);
    console.log("[email-verify-request] verification mail sent for user", ud.user.id);
    return json({ ok: true });
  } catch (err: any) {
    console.error("[email-verify-request] error:", err && err.message);
    return json({ ok: false, error: "internal" }, 500);
  }
});
