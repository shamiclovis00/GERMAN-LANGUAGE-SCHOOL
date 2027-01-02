# send-registration-email

Sends the emails for a new registration through Resend:

1. a notification to the school (reply-to: the student), and
2. a confirmation to the student (reply-to: the school's inbox).

## How it is called

`src/pages/Register.tsx` generates the registration ID in the browser (visitors
cannot read registrations back under RLS), inserts the row, then calls this
function with `{ "registration_id": "<uuid>" }` only. The function reads the
details from `public.registrations` with the service role.

* Unknown ID: 404. Registration older than 24 hours: 410.
* Each email uses the Resend idempotency key `registration-<id>-school` /
  `registration-<id>-student`, so repeated calls do not send duplicates.
* The registration is saved before the call, so an email failure never blocks
  or loses it; the form still shows "Registration submitted!".

## Secrets (Lovable Cloud → Secrets)

| Name | Value |
|---|---|
| `RESEND_API_KEY` | Resend API key |
| `RESEND_FROM` | sender on the verified domain, e.g. `German Language School <noreply@germanlanguageschool.site>` |
| `REGISTRATION_EMAIL_TO` | the school's inbox (`germanlanguageschoolkm@gmail.com`) |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by the platform. If
any secret is missing, the function logs its name and returns 500 with
`{ "error": "Email is not configured on the server", "missing": [...] }`.

The sending domain `germanlanguageschool.site` must be verified in Resend
(DKIM, SPF and MX records on `send.` in Vercel DNS).
