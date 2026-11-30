# IPO Desk

IPO Desk is a mobile-friendly dashboard for Indian Mainboard and SME IPOs. It shows IPO dates, lot sizes, subscription rates, and grey market premium (GMP) history from InvestorGain. [Open IPO Desk](https://ipo-desk-two.vercel.app)

- Explore and sort open, upcoming, and closed IPOs.
- View issue details, daily GMP, and estimated gain per lot.
- Save a watchlist and encrypted PAN profiles in your browser, then check KFintech allotments when needed.
- Install the dashboard as a home-screen app or ask the built-in assistant about IPO terms.

The app uses Next.js, TypeScript, and a Turso database on Vercel. Background phone notifications require push credentials and a scheduler.

## Local development

Use Node.js 22.13 or later. From the repository root in PowerShell:

```powershell
npm ci
$env:TURSO_DATABASE_URL = 'file:./ipo-desk-local.db'
npm run db:migrate
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000). See [VERCEL.md](VERCEL.md) for deployment, database, and background notification configuration.
