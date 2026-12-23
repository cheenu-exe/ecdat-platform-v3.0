# ECDAT: Google OAuth with Supabase

ECDAT uses Supabase Auth with Google and PKCE. The Vite client sends the Supabase
access token in its tRPC Authorization header. The server validates the token
with Supabase Auth before looking up or creating an internal user profile.
Saved scans remain scoped to the authenticated internal user ID.

## 1. Database

Create a fresh PostgreSQL schema in your Supabase project by running
[the initial SQL migration](../drizzle/postgres/0000_initial_supabase.sql)
in the Supabase SQL Editor once. The seven application tables have row-level
security enabled with no public client access; only the server uses its private
database connection. This is not a data migration from any previous MySQL instance.
Do not rerun against an existing schema without reviewing the tables first.

In Supabase Connect, copy the PostgreSQL **transaction pooler** connection URI
(port 6543) and replace the password placeholder with the database password
(URL-encoded when necessary). Store it only in the Vercel server-side
`DATABASE_URL` environment variable. The driver disables prepared statements.

## 2. Vercel environment variables

Add these to Production (and Preview if desired):

- DATABASE_URL: PostgreSQL transaction pooler URI
- SUPABASE_URL: Supabase project HTTPS URL
- SUPABASE_PUBLISHABLE_KEY: project publishable key
- VITE_SUPABASE_URL: same project URL
- VITE_SUPABASE_PUBLISHABLE_KEY: same publishable key
- ADMIN_EMAIL: optional verified email to assign the admin role

Do not expose database passwords, OAuth client secrets or secret/service-role
keys in VITE_* variables. No Supabase secret key is required for this flow.
The old Manus OAuth variables are no longer needed for sign-in.
Other integration variables are independent of authentication.
Use Node.js 22 or newer. Redeploy after changing the environment variables.

## 3. Enable Google OAuth

Follow https://supabase.com/docs/guides/auth/social-login/auth-google to create
a Google OAuth web application. Use the Supabase-provided callback URL
(`https://PROJECT_REF.supabase.co/auth/v1/callback`) as an authorized redirect
URI in Google Cloud. Set your deployed app origin as an authorized JavaScript
origin. Enter the Google client ID and secret in **Supabase Authentication >
Providers > Google** and enable the provider. If the OAuth consent screen is
in testing mode, add your own account as a test user.

Under Supabase Authentication > URL Configuration set Site URL to your deployed
ECDAT origin and add the exact deployed root URL (including trailing slash) to
Redirect URLs. For local testing add your local origin with a trailing slash.
Never paste OAuth secrets into the source code.

## 4. Verify

Open ECDAT, select Sign in with Google, complete consent and confirm the
account appears in the sidebar. Run a scenario, reload and verify saved history,
then sign out and verify that only the sign-in page is accessible. Direct dashboard routes and ECDAT API calls must require authentication. A second
account must not see the first account's saved scans.
