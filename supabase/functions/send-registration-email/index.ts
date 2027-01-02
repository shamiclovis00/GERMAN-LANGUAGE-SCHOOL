// send-registration-email
//
// Called by the registration form with { registration_id } only. The details are
// read from the database here with the service role, never taken from the browser.
// Sends two emails through Resend: a notification to the school and a confirmation
// to the student. Each uses an idempotency key per registration and recipient, so a
// repeated call does not send duplicates. Registrations older than 24 hours are refused.
//
// Secrets: RESEND_API_KEY, RESEND_FROM (sender on the domain verified in Resend),
// REGISTRATION_EMAIL_TO (the school's inbox; also the reply-to of the student email).
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by the platform.

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  type EmailMessage,
  type Registration,
  type SendResult,
  isTooOld,
  isUuid,
  missingSecrets,
  redact,
  sendRegistrationEmails,
} from "./lib.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function sendEmail(apiKey: string, message: EmailMessage, key: string): Promise<SendResult> {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify(message),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = `${res.status} ${body?.name ?? ""} ${body?.message ?? ""}`.trim();
      return { ok: false, error };
    }
    return { ok: true, id: String(body?.id ?? "") };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  const missing = missingSecrets((name) => Deno.env.get(name));
  if (missing.length) {
    console.error(`send-registration-email: missing secrets: ${missing.join(", ")}`);
    return json(500, { error: "Email is not configured on the server", missing });
  }
  const apiKey = Deno.env.get("RESEND_API_KEY")!;
  const from = Deno.env.get("RESEND_FROM")!;
  const school = Deno.env.get("REGISTRATION_EMAIL_TO")!;

  let registrationId: unknown;
  try {
    registrationId = (await req.json())?.registration_id;
  } catch {
    return json(400, { error: "Body must be JSON: { registration_id }" });
  }
  if (!isUuid(registrationId)) return json(400, { error: "registration_id must be a UUID" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin
    .from("registrations")
    .select("id, full_name, email, phone, level, preferred_time, class_mode, created_at")
    .eq("id", registrationId)
    .maybeSingle();

  if (error) {
    console.error("send-registration-email: could not read registration:", redact(error.message));
    return json(500, { error: "Could not read the registration" });
  }
  if (!data) return json(404, { error: "Unknown registration" });

  const registration = data as Registration;
  if (isTooOld(registration.created_at, Date.now())) {
    return json(410, { error: "Registration is older than 24 hours" });
  }

  const { school: schoolResult, student: studentResult } = await sendRegistrationEmails(
    (message, key) => sendEmail(apiKey, message, key),
    registration,
    from,
    school,
  );

  for (const [who, r] of [["school", schoolResult], ["student", studentResult]] as const) {
    if (r.ok) console.log(`send-registration-email: ${who} email sent for ${registration.id}: ${r.id}`);
    else console.error(`send-registration-email: ${who} email failed for ${registration.id}: ${redact(r.error)}`);
  }

  const ok = schoolResult.ok && studentResult.ok;
  return json(ok ? 200 : 502, {
    school: schoolResult.ok ? "sent" : "failed",
    student: studentResult.ok ? "sent" : "failed",
  });
});
