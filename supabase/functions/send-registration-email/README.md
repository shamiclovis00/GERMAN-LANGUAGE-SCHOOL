# Registration Email Notification Setup

## Overview
When a student registers through the registration form, an email notification containing all their registration details is automatically sent to `germanlanguageschoolkm@gmail.com`.

## How It Works

1. **User submits registration** → Registration data is saved to Supabase
2. **Edge Function invoked** → `send-registration-email` function is called with student details
3. **Email sent to admin** → Email containing student information is sent to the footer email

## Setup Instructions

### Step 1: Deploy the Edge Function
Deploy the Supabase Edge Function to your project:

```bash
supabase functions deploy send-registration-email
```

### Step 2: Configure Email Service in Supabase
You need to set up email sending in your Supabase project. Choose one of these options:

#### Option A: Using Supabase Auth Email (Recommended)
1. Go to your Supabase project dashboard
2. Navigate to **Authentication → Email Templates**
3. Enable email confirmations if not already enabled
4. Configure your SMTP settings or use Supabase's default email service

#### Option B: Using Resend (Alternative)
1. Sign up for [Resend](https://resend.com)
2. Get your API key
3. Add the following environment variables to your Supabase project:
   - `RESEND_API_KEY`: Your Resend API key
4. Update the Edge Function to use Resend instead

#### Option C: Using SendGrid (Alternative)
1. Sign up for [SendGrid](https://sendgrid.com)
2. Get your API key
3. Add the following environment variables to your Supabase project:
   - `SENDGRID_API_KEY`: Your SendGrid API key
4. Update the Edge Function to use SendGrid

### Step 3: Update Environment Variables
Set the following environment variables in your Supabase project:

```
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

## Email Template
The email sent to the admin includes:
- Student's full name
- Email address
- Phone number
- Selected German level (A1, A2, B1, B2)
- Preferred class time (morning, evening, weekend)
- Class mode (in-person or online)
- Action reminder to contact the student via WhatsApp

## Testing

To test locally:

```bash
supabase functions invoke send-registration-email --local \
  --body '{
    "full_name": "Test Student",
    "email": "student@example.com",
    "phone": "+250700000000",
    "level": "A1",
    "preferred_time": "morning",
    "class_mode": "online"
  }'
```

## Troubleshooting

### Email not being sent
- Check that the Edge Function is deployed: `supabase functions list`
- Verify that email service is configured in Supabase
- Check Supabase logs: Go to **Functions → Logs** in dashboard
- Ensure the `SUPABASE_SERVICE_ROLE_KEY` is set correctly

### CORS Issues
The function is configured with CORS headers to allow cross-origin requests from the frontend.

## Important Notes
- Emails are sent asynchronously, so they may take a few seconds to arrive
- If email sending fails, the registration is still saved (email is non-blocking)
- Monitor the function logs in the Supabase dashboard for any errors
