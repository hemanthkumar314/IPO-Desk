# IPO Desk

IPO Desk is a mobile-friendly dashboard for Indian Mainboard and SME IPOs. It shows IPO dates, lot sizes, subscription rates, and grey market premium (GMP) history for each issue. [Open IPO Desk](https://ipo-desk-two.vercel.app)

- Explore and sort open, upcoming, and closed IPOs.
- View issue details, daily GMP, and estimated gain per lot.
- Save a watchlist and encrypted PAN profiles in your browser. Check IPO allotments directly with MUFG Intime.
- Install the dashboard as a home-screen app or ask the built-in assistant about IPO terms.

The app uses Next.js, TypeScript, and a Turso database on Vercel. Background phone notifications require push credentials and a scheduler.

## Dashboard timing and filters

Subscription status follows Indian Standard Time (IST). An IPO moves from **Upcoming** to **Open** at 10:00 am on its opening date and to **Closed** at 5:00 pm on its closing date.

**All IPOs** and **Closed** include closed issues only when their scheduled allotment date is today or one of the previous nine calendar days in India. Closed issues with future or missing allotment dates are excluded from both tabs. You can still find older saved issues in **Watchlist** while they remain in the market feed.

## Market data and GMP history

IPO Desk refreshes its IPO list every 15 minutes. If InvestorGain fails or its report has no readable schedule, the dashboard switches to the [IPO Master directory](https://ipomaster.net/all-ipos) and identifies the backup above the listings. It retries InvestorGain on the next refresh. If both feeds fail, the dashboard shows the last successful list with its original fetch time when available.

[InvestorGain](https://www.investorgain.com/report/ipo-gmp-live/331/) supplies listings, issue dates, price bands, lot sizes, subscription figures and GMP history. The importer locates report columns by their headings. On each uncached detail refresh, IPO Desk compares dated GMP readings from InvestorGain, [IPOWatch](https://ipowatch.in/), [IPOGyani](https://ipogyani.com/) and [IPO Master](https://ipomaster.net/). Each chart date uses the latest available quote in Indian Standard Time. A timed quote wins over a date-only quote on the same day. Exact ties favor live readings, then InvestorGain, IPOWatch, IPOGyani and IPO Master in that order. The dashboard shows the winning publisher and marks a saved reading as **Last known** when newer data is unavailable. The snapshot identifies the quote source and marks cached readings.

- Estimated gain per lot equals GMP per share multiplied by shares per lot. The percentage uses the upper issue price as the denominator.
- The chart keeps one point per reported date. A single reading appears as one point. Missing dates stay blank, and an explicit ₹0 reading appears as zero.
- GMP is an unofficial market estimate. Actual listing prices can differ.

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
