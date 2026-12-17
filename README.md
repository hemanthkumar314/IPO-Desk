# IPO Desk

IPO Desk is a mobile-friendly dashboard for Indian Mainboard and SME IPOs. It shows IPO dates, lot sizes, subscription rates, and grey market premium (GMP) history from InvestorGain. [Open IPO Desk](https://ipo-desk-two.vercel.app)

- Explore and sort open, upcoming, and closed IPOs.
- View issue details, daily GMP, and estimated gain per lot.
- Save a watchlist and encrypted PAN profiles in your browser. Check IPO allotments directly with MUFG Intime.
- Install the dashboard as a home-screen app or ask the built-in assistant about IPO terms.

The app uses Next.js, TypeScript, and a Turso database on Vercel. Background phone notifications require push credentials and a scheduler.

## InvestorGain market data

The dashboard gets its IPO list from InvestorGain’s live GMP report. Each IPO snapshot reads GMP history, lot size, issue dates, and subscription figures from the corresponding InvestorGain company detail page. Fields appear as available when InvestorGain publishes them. [InvestorGain live IPO report](https://www.investorgain.com/report/ipo-gmp-live/331/)

## Check MUFG allotments

1. Add your profiles under **Saved PANs**.
2. Open **Allotments**, choose an issue from the **MUFG IPO** list, and select **Check all saved PANs**.
3. Review the status and allotted shares for each profile. Confirmed results are saved in this browser.

The selector lists IPOs that MUFG currently makes available for lookup. IPO Desk sends each saved PAN through its lookup endpoint to MUFG only when you start a check. If a lookup requires verification or is unavailable, use the official portal. [MUFG Intime allotment portal](https://in.mpms.mufg.com/Initial_Offer/public-issues.html)

## Local development

Use Node.js 22.13 or later. From the repository root in PowerShell:

```powershell
npm ci
$env:TURSO_DATABASE_URL = 'file:./ipo-desk-local.db'
npm run db:migrate
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000). See [VERCEL.md](VERCEL.md) for deployment, database, and background notification configuration.
