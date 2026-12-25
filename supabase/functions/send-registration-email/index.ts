// filepath: supabase/functions/send-registration-email/index.ts

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { Resend } from "npm:resend@2.0.0";

// Initialize Resend
const resend = new Resend(Deno.env.get("RESEND_API_KEY")!);

// CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// Define interface
interface RegistrationData {
  full_name: string;
  email: string;
  phone: string;
  level: string;
  preferred_time: string;
  class_mode: string;
}

// Sender must be on a domain verified in Resend. Set RESEND_FROM in the
// function's secrets, e.g. "German Language School <noreply@your-verified-domain.com>".
const FROM = Deno.env.get("RESEND_FROM") ?? "noreply@germanlanguageschool.com";
const TO = Deno.env.get("REGISTRATION_EMAIL_TO") ?? "germanlanguageschoolkm@gmail.com";

const escapeHtml = (value: unknown) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

// Send email function using Resend
async function sendEmail(raw: RegistrationData) {
  const data = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, escapeHtml(v)]),
  ) as unknown as RegistrationData;
  const html = `
    <h2>New Registration Submission</h2>
    <p>A new student has registered for German Language School courses.</p>

    <table border="1" style="border-collapse: collapse; width: 100%;">
      <tr><td><strong>Full Name</strong></td><td>${data.full_name}</td></tr>
      <tr><td><strong>Email</strong></td><td>${data.email}</td></tr>
      <tr><td><strong>Phone</strong></td><td>${data.phone}</td></tr>
      <tr><td><strong>Level</strong></td><td>${data.level}</td></tr>
      <tr><td><strong>Preferred Time</strong></td><td>${data.preferred_time}</td></tr>
      <tr><td><strong>Class Mode</strong></td><td>${data.class_mode}</td></tr>
    </table>

    <p>Please contact the student via WhatsApp: <strong>${data.phone}</strong></p>
  `;

  try {
    // resend@2 returns { data, error } instead of throwing on API errors.
    const { data: sent, error } = await resend.emails.send({
      from: FROM,
      to: TO,
      subject: `New Registration: ${String(raw.full_name).replace(/[\r\n]+/g, " ").slice(0, 100)}`,
      html,
    });

    if (error) {
      console.error("Resend rejected the email:", error);
      return { success: false, message: "Email failed but registration captured" };
    }

    console.log("Email sent:", sent?.id);

    return {
      success: true,
      message: "Email sent successfully",
    };
  } catch (error) {
    console.error("Resend error:", error);

    return {
      success: false,
      message: "Email failed but registration captured",
    };
  }
}

// Main handler
serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const data: RegistrationData = await req.json();

    // Validate required fields
    if (!data.full_name || !data.email || !data.phone) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const result = await sendEmail(data);

    return new Response(JSON.stringify(result), {
      status: result.success ? 200 : 502,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Handler error:", error);

    return new Response(
      JSON.stringify({
        success: false,
        message: "Something went wrong",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});