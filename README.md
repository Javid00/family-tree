# Family Tree

An invite-only family tree built with React, Supabase, React Flow, and dagre.

## Supabase setup

1. Open the Supabase project at `https://supabase.com/dashboard/project/fmfbkjfuovxtamthtajf`.
2. In **Authentication → Providers → Email**, enable email/password sign-in.
3. Enable email confirmation and set **Confirm email** to on.
4. Use the public project URL and publishable key in `.env.local`:

```text
VITE_SUPABASE_URL=https://fmfbkjfuovxtamthtajf.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<your-public-publishable-key>
```

Never place the Supabase service-role/secret key in `.env.local`, the frontend, or GitHub Actions secrets.

## Database and Storage

Install the Supabase CLI and log in, then link and push the migration:

```bash
npm install
npx supabase login
npx supabase link --project-ref fmfbkjfuovxtamthtajf
npm run supabase:db:push
```

The migration creates the `people` and `invites` tables, row-level security policies, relationship RPCs, and the private `photos` Storage bucket.

Create the first admin invite in **Table Editor → invites**:

```text
email: admin@example.com
admin: true
used_by: null
used_at: null
```

## Deploy Edge Functions

Deploy all three functions:

```bash
npx supabase functions deploy claim-membership
npx supabase functions deploy add-link
npx supabase functions deploy delete-person
```

Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed Edge Functions. Do not add them manually as secret values to source files.

## Run locally

```bash
npm install
npm test
npm run build
npm run dev
```

Create an account, verify the email through Supabase, and use **Activate access** on `/join`.

## GitHub Pages

GitHub Pages is included with GitHub Free. Add these repository secrets:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
```

Enable Pages in repository settings with **GitHub Actions** as the source. The included workflow deploys `dist` on pushes to `main`. For public access, the repository or Pages configuration must permit public viewing.

## Known limitations

- Supabase Storage signed photo URLs expire unless they are refreshed.
- The app does not implement per-user rate limits.
- Invites are manual and single-use.
- There is no general profile-edit UI.
- Dagre does not align partners on a guaranteed shared row.
