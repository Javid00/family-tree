# Family Tree

An invite-only family tree built with React, Firebase, React Flow, and dagre.

## Firebase setup

1. Create a Firebase project and register a Web app.
2. Enable Authentication → Sign-in method → Email/Password.
3. Enable **Email enumeration protection** and configure password policy recommendations (the app itself requires at least 12 characters when signing up).
4. Create a Firestore database and a default Cloud Storage bucket.
5. Upgrade the project to the **Blaze** plan. Create a budget and a budget alert in Google Cloud Console before deployment.
6. Copy `.env.example` to `.env` and fill in the Firebase Web app values.
7. Replace `YOUR_BUCKET` in `firestore.rules` with the bucket name shown in Firebase Storage, for example `my-project.appspot.com`.

In Firebase App Check, register this app with reCAPTCHA v3, add the site key to `VITE_RECAPTCHA_SITE_KEY`, and enable App Check enforcement for Authentication, Firestore, Storage, and Functions. Local development uses the App Check debug token automatically.

## Create the first admin invite

In Firestore Console, add a document under `invites` with its document ID set to the lowercase email address, for example `admin@example.com`, and fields:

```text
admin: true
usedBy: (none)
usedAt: (none)
```

Create the account through the app, verify the email, then use **Activate access** on `/join`. Additional family invite documents can be created with `admin: false` or omit `admin`.

## Install and run

```bash
npm install
npm test
npm run build
npm --prefix functions install
npm --prefix functions run build
npm run dev
```

## Local emulator testing

The repository includes a demo emulator configuration, so no real Firebase credentials are required for local testing:

```bash
npm run emulators
npm run seed:emulators
npm run dev
```

Open `http://127.0.0.1:5173` and `http://127.0.0.1:4000` for the app and Emulator UI.

Create an account using `admin@example.com` and a password of at least 12 characters. Verify the account in the Emulator UI → Authentication, then use **Activate access** on `/join`. The seeded invite grants admin access.

## Deploy

```bash
firebase use <project-id>
firebase deploy --only functions
firebase deploy --only firestore:rules,storage
npm run build
firebase deploy --only hosting
```

The Cloud Functions source uses TypeScript and Node 20.

## GitHub Pages (optional)

Add the six `VITE_*` values as GitHub Actions repository secrets. Enable Pages with the **GitHub Actions** source. The included workflow builds with the repository secrets and deploys `dist` on pushes to `main`.

## Known limitations

- Photo URLs are bearer-like URLs; Storage security rules control access, but anyone who obtains a URL may still be able to request the object.
- Cloud Functions do not implement per-user rate limits.
- Invites are manual and single-use.
- There is no general profile-edit UI beyond creating people and uploading/deleting records.
- Dagre does not align partners on a guaranteed shared row.
