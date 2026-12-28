# Deploy IPO Desk on Vercel

The production project tracks [IPO-Desk on GitHub](https://github.com/hemanthkumar314/IPO-Desk). Each push to `main` triggers a Vercel build from the repository root using `npm run build`. Successful builds publish to [IPO Desk](https://ipo-desk-two.vercel.app/).

To check a release, open [Vercel Deployments](https://vercel.com/hemanths-projects-41a6c85c/ipo-desk/deployments) and compare the production commit with the latest commit on `main`.

1. Create or connect a Turso database. Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` as server environment variables for each deployment environment.
2. Run `npm run db:migrate` with the same database URL and token injected in the terminal. This applies the schema to an empty database and records which migrations ran.
3. Deploy with the Vercel CLI or import the folder through a repository you control. Validate the market and registrar catalogue routes on the resulting URL.

The Vercel edition uses browser-local PANs, results and watchlists. The browser stores them per site address. Add saved profiles again on the new address and enable notifications on that address when background dispatch is configured. Records in the original ChatGPT Site database stay with that Site.

For background push, configure `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (an HTTPS contact URL or a mailto address), `PAN_ENCRYPTION_KEY` (a base64-encoded 32-byte key), and `CRON_SECRET` (a random server secret). Configure an hourly scheduler that sends an authenticated GET to `/api/notifications/dispatch` with `Authorization: Bearer <CRON_SECRET>`. Use a scheduler that supports hourly jobs. Keep secrets in Vercel's environment settings.

For local development, use Node 22.13 or later. The database can be a disposable local file:

```powershell
npm ci
$env:TURSO_DATABASE_URL = 'file:./ipo-desk-local.db'
npm run db:migrate
npm run dev
```
