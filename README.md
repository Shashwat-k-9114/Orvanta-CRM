# Orvanta

Multi-tenant CRM and operations platform with industry editions, a marketing website and a platform console for running the business that sells it. "Orvanta" is a working name.

## Run it

```
npm install
npm run dev
```

Open http://127.0.0.1:4000. No database or cloud account is needed: data is kept in `.data/`.

1. First visit `/setup`. The setup token is in `.env.local` (created on first start). This creates **your** company, which gets the platform console.
2. Use a private window and `/signup` to create a customer business and pick an industry.
3. Back in your account, open **Platform console** to see the signup. It is also in your Pipeline.

`npm test` runs the checks, including that one business cannot reach another's data.

## What each trade gets

| Edition | Specialist tools |
|---|---|
| Shops, distributors | Billing counter with barcode entry, receipts, UPI code, credit; goods received, batches, expiry |
| Restaurants | Table orders, kitchen screen, table billing, reservations |
| Hotels | Room calendar, folio and check-out bill, automatic housekeeping task |
| Hospitals | Bed list, bed-day billing and discharge, pharmacy counter, claims |
| Clinics | Doctor day view, printable prescriptions, pharmacy counter |
| Factories | Bills of materials, shortage view, material consumption, batches |
| Schools, colleges | Attendance register, marks and report cards, timetable with teacher clash check, library, transport routes, staff list, bulk fees |
| Gyms | Raise fees in bulk, collect, receipts |
| Distributors, field teams, factories | Daily visit plan, check-in with location, field orders, targets |
| Auto service | Job charges and job bill, stock |
| Salons | Stylist day view, billing counter |

Every edition has a day report, CSV import and a full data backup. Stock-holding editions also have inventory: reorder suggestions, purchase orders, receiving, stock counts, barcode labels and supplier dues.

## What makes it different: Today's Moves

The home screen is a ranked list of what to do now (money to collect, follow-ups, quotes gone quiet, dated items, low stock, tasks), with a WhatsApp message in English or Hindi. The rules are in `server/moves.js`; there is no AI service and no running cost, and nothing is sent without the user pressing send. Have a native Hindi speaker check the message wording. Do not claim nobody else offers this: it has not been researched.

## Barcodes

- USB or Bluetooth scanners that behave like a keyboard work at the billing counter and when receiving stock. No setup.
- **Camera** uses the phone or webcam. It needs https (or your own computer) and camera permission.
- **Inventory → Create missing barcodes**, then **Print labels**, for goods without a printed code.

Tested in Chrome with a simulated scanner and with a printed label fed in as the camera picture. Try your real scanner, printer and phones (including an iPhone) before promising it to a shop.

## Before schools and field teams use it

- Student records are children's data. Ask your lawyer what India's DPDP Act requires, including parental consent.
- Tell field staff that check-in records their location. Phone location can be wrong or faked.
- The school tools do not include payroll, online classes, admissions testing, hostel, or board-specific report formats.

## Get your first money before registering or buying anything

1. Put it online (below). Customers cannot use a copy on your laptop.
2. In your own account, open **Settings** and check your name and **UPI ID** (the default is set in `shared/brand.js`). Customers then see a scan-to-pay code under **Plan & billing**.
3. A customer pays and types the UPI reference number. You get a task.
4. **Check the money in your bank or UPI app.** Never activate on the reference number alone.
5. In **Platform console**, open the business and set **Paid until**.

Subscriptions carry no GST until you enter **your** GSTIN in Settings; from then on 18% is added automatically (CGST + SGST for customers in your state, IGST for others, none for USD customers, which needs an LUT). Setting a later **Paid until** in the Platform console raises the invoice in your own Invoices. Customer businesses likewise only show GST once they enter a GSTIN. GSTIN (15 characters) and PAN (10) are validated everywhere, including the GSTIN check digit.

There is no free plan: after the trial (Platform console → Pricing) an unpaid account is read-only. Owners can still sign in, export and pay, and website enquiries still arrive.

Ask an accountant early: whether you must register yet (there is a turnover threshold), how to declare this income, and whether your bank allows business receipts on a personal UPI ID.

A sensible order for the money as it arrives: domain name and email address, accountant and business registration, legal review of terms and privacy, payment gateway (usually needs the registration), then messaging APIs.

**Locked out?** `node scripts/reset-password.mjs you@example.com` (set `DATABASE_URL` for the live site). Customer owners are reset from the Platform console.

## How your company runs on it

| Job | Where |
|---|---|
| New signups and website enquiries | Pipeline (arrive automatically) |
| Upgrade requests | Tasks (arrive automatically) |
| Record a payment and activate | Platform console → business → set **Paid until** |
| Suspend an account | Platform console → business |
| Change prices, trial length, coupons | Platform console → Pricing |
| Customer support | Support tickets |

## Make it yours

| Change | File |
|---|---|
| Name, tagline, email, web address | `shared/brand.js` (also `index.html`, `public/icon.svg`, `public/manifest.webmanifest`) |
| Default prices and limits | `shared/pricing.js` |
| Add or edit an industry | `shared/industries.js` (page, SEO and sitemap follow automatically) |
| Website copy, FAQ, legal text | `shared/site.js` |

The FAQ and search descriptions quote default prices from `shared/pricing.js`. If you change prices in the console, the pricing calculator updates at once, but update that file too so search text matches.

## Put it online (Vercel + Neon)

1. Create a Neon Postgres database.
2. Create a Vercel project from this folder.
3. Set `DATABASE_URL`, `SETUP_TOKEN` (long and random) and `SITE_URL` (your https address).
4. Deploy, then open `/setup`.

The local run and tests use the same API code against an embedded Postgres. Vercel's Hobby plan is for non-commercial use, so a paid product belongs on Pro.

## Countries and languages

- A business picks its country at sign-up (165 supported in `shared/region.js`). Currency, tax name and usual rate, tax-ID label, phone code, dates and number formats follow. The country is locked once bills, invoices or payments exist.
- Indian features (GSTR-1, Tally, UPI, IndiaMART, HSN, e-way bill, 80G, FCRA) appear only for businesses in India. Everyone else gets a tax report by rate and their own payment link as a scan-to-pay code.
- Screens: English, Hindi, Spanish, Arabic (right to left). Customer messages: those plus French, German and Portuguese. Text is written in English in the code; `scripts/i18n-babel.mjs` wraps it at build time and `tests/languages.test.js` fails if a line has no translation. Have a native speaker read Spanish and Arabic before spending on ads there.
- The website itself is in English.

## Not built yet

Do not sell these as features.

- Payment gateway: scan-to-pay codes are shown, but nothing confirms the customer's payment automatically
- International card subscriptions: outside India a plan request arrives as a task and you send a payment link
- Government e-invoicing (India IRP, Mexico CFDI, Brazil NF-e, Italy SdI, Saudi ZATCA and others) and tax filing
- Single sign-on, public API, native phone apps
- Lab, device or insurer integration; certified medical records
- Offline billing (the counter needs internet), printed kitchen tickets, cash drawer control
- Payroll, full accounting, multi-level materials planning
- More than one currency inside one customer's books

Lists load up to 5,000 records of each kind and are filtered in the browser. Add server-side paging before very large customers.

## Before charging anyone

- Check the name for trademark and domain availability.
- Have a lawyer review the privacy policy and terms, which are plain starting drafts (India's DPDP Act, and health data for clinics and hospitals).
- Replace the placeholder email and web address in `shared/brand.js`.
- This code was adapted from work done for a travel client. Confirm your agreement with them lets you reuse it commercially.
- Turn on database backups.

## Switching on payments and email

Both are optional. Without these keys the app keeps working: plans are paid by UPI reference and activated by hand, and password resets go through you.

| Vercel environment variable | What it turns on |
|---|---|
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | "Continue to pay" on Plan & billing creates a Razorpay payment link (UPI, card, netbanking) for the exact price |
| `RAZORPAY_WEBHOOK_SECRET` | Point a Razorpay webhook for `payment_link.paid` at `https://YOUR-DOMAIN/api/hooks/razorpay`. A paid link activates the plan once, checks the amount, and raises your invoice |
| `RESEND_API_KEY`, `EMAIL_FROM` | Forgot-password emails, trial-ending emails and the owners' morning email of moves (Growth and Business). Verify your domain in Resend first |
| `CRON_SECRET` | Lets Vercel Cron call `/api/cron/hourly` every hour; each business is served at 8 in the morning in its own time zone (set in `vercel.json`) |
| `SITE_URL` | Your live address, used in email links and the Razorpay return page |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Store uploads in Cloudflare R2 instead of Postgres. Older files keep working and move across each night (or from Platform console → Move 25 now). Optional `R2_ENDPOINT` overrides the account URL |

## Plans at a glance

| | Starter | Growth | Business |
|---|---|---|---|
| Users | up to 10 | up to 100 | up to 1,000 |
| Storage per user | 2 GB | 5 GB | 10 GB |
| GSTR-1 export, two-step sign-in, CSV and backup | ✓ | ✓ | ✓ |
| Activity log, Tally export, morning email | | ✓ | ✓ |
| Your logo and colours | | | ✓ |

All limits are checked on the server. Lowering seats signs out the newest extra users; an unpaid account becomes read-only.
