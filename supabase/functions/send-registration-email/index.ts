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

// Send email function using Resend
async function sendEmail(data: RegistrationData) {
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
    const response = await resend.emails.send({
      from: "noreply@germanlanguageschool.com", // ⚠️ must be verified in Resend
      to: "germanlanguageschoolkm@gmail.com",
      subject: `New Registration: ${data.full_name}`,
      html,
    });

    console.log("Email sent:", response);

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
      status: 200,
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