# Family Tree

An invite-only family tree app with React, Supabase Auth, Postgres, Storage, and Edge Functions. A single Supabase project contains multiple logically isolated trees; row-level security ensures users only access trees where they have membership.

## Supabase project setup

1. In Supabase, enable **Authentication → Providers → Email** and email confirmation.
2. Set **Authentication → URL Configuration → Site URL** to the deployed app URL. Add that URL and `http://localhost:5173` to allowed redirect URLs; password recovery emails redirect to the app URL before opening the reset screen.
3. Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local` for local work. For Pages builds, set those as GitHub Actions repository secrets. Never use a Supabase service-role/secret key in frontend code or GitHub Actions.

## Apply database schema

Install the Supabase CLI and authenticate, then link the project and apply migrations to the hosted database:

```powershell
npx --yes supabase@latest login
npx --yes supabase@latest link --project-ref fmfbkjfuovxtamthtajf
npx --yes supabase@latest db push --remote --yes
```

The multi-tree migration intentionally does **not** assign existing `people` rows to a tree. Those rows remain in the database with a null `tree_id` and are inaccessible through the new tree interface. New records are always created within a selected tree.

The person-name migration adds `first_name` and `last_name`, backfills them by splitting existing names at the first word, and preserves `name` as the display value.

## Platform administrator bootstrap

Platform admins approve new-tree requests. To designate the first platform admin, add a row in **Table Editor → invites** with the admin’s lowercase email and `admin = true`. Sign in as that verified user and open the app’s `/#/join` route to activate the admin invite. The invite is single-use.

## Deploy Edge Functions

Deploy the functions to the linked hosted project:

```powershell
npx --yes supabase@latest functions deploy claim-membership --remote=fmfbkjfuovxtamthtajf --yes
npx --yes supabase@latest functions deploy add-link --remote=fmfbkjfuovxtamthtajf --yes
npx --yes supabase@latest functions deploy delete-person --remote=fmfbkjfuovxtamthtajf --yes
npx --yes supabase@latest functions deploy invite-tree-member --remote=fmfbkjfuovxtamthtajf --yes
```

Edge Functions use Supabase’s injected service-role environment variable only server-side. Configure email delivery in **Authentication → SMTP Settings** for invitation and confirmation emails. Existing users can accept a tree invitation inside the app; admins should share the app URL with them.

## User and tree workflow

- Users sign up with email/password and confirm their email.
- From **Access & trees**, a user can request a new tree; only a platform admin can approve it. Approval creates the tree and makes the requester its owner.
- Tree owners/admins can invite users by email and approve/decline join requests. Invitees sign in with the invited email and accept the invitation; other users can discover tree names and request access.
- Membership is scoped to one tree. People, parent/partner links, and photos are isolated by `tree_id` and row-level/storage policies.
- Selecting a person centers the view on them and shows their connected family in generation rows, ordered by birth date; unrelated people are hidden until selected.
- Dotted, view-only connections show calculated relatives derived from recorded parent/partner links; calculated relationships are not saved as new links.

## Run and verify locally

```powershell
npm install
npm test
npm run build
npm run dev
```

## GitHub Pages

The GitHub Actions workflow builds and publishes `dist`. The repository must be public on plans that do not support Pages for private repositories. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as repository Actions secrets and set Pages source to **GitHub Actions**.

## Known limitations

- Invitations for new accounts rely on Supabase Auth email delivery; existing users see invitations in-app and may need the app URL shared with them.
- Photos use expiring signed URLs; clients refresh them when loading the tree.
- Face detection runs locally when the browser supports its Face Detector API; users can also create a crop manually. Only a selected crop is uploaded.
- There are no per-user rate limits.
- No tree deletion workflow is provided.
- Tree access requests and platform tree approvals are reviewed manually.
- Dagre does not guarantee that partners share a row.
