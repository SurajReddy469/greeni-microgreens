# Verification record

The release was exercised with Node.js 24, a clean npm installation and the production Next.js server. Tests used isolated development data. No customer records, real email recipients or merchant financial transactions were used.

| Check | Result |
| --- | --- |
| Install from the shipped lockfile | Passed with `npm ci` |
| ESLint | Passed |
| Strict TypeScript check | Passed |
| Production build | Passed |
| Database, identity, payment and policy tests | 12 passed |
| Playwright browser tests | 8 passed across desktop and mobile project runs |

## Workflow coverage

The database suite verifies catalogue and image integrity, serviceable PIN checks, server pricing, coupon eligibility, zero-payable checkout, idempotent reservations, settlement and expiry. Two competing checkout requests contend for one remaining pack. Another test changes a product name and confirms the historical order line retains its earlier snapshot.

The identity and access tests cover registration, email verification, single-use recovery links, password reset and guest tracking tokens. A PostgreSQL-compatible test instance applies the Supabase SQL with fixture Auth and Storage schemas. Authenticated and anonymous roles exercise customer row isolation and privileged-table restrictions.

Offline provider fixtures exercise server-side Razorpay order creation, callback signatures, server-confirmed capture, recurring subscription creation and renewal, duplicate webhooks and partial or full refunds. The local settlement flow schedules subscription deliveries and records delivery pauses separately from billing.

The browser suite exercises product filtering, a persisted bag, guest-to-account cart merging, guest checkout, unsupported PIN handling, account registration, sign-in, admin denial, subscription purchase, pause requests, inventory changes, admin reporting, enquiries and newsletter sign-up. Mobile testing covers the navigation drawer, horizontal bounds and a complete simulated checkout. The homepage was inspected at desktop and phone widths. Axe reported no violations for the tested WCAG A/AA rules on either homepage viewport.

## Performance

Three Lighthouse 13.6.0 simulated-mobile runs measured the homepage on the locally served production build. Scores and timings vary with device, network and hosting.

| Metric | Median | Range across three runs |
| --- | ---: | ---: |
| Performance | 95/100 | 93–96 |
| Accessibility | 100/100 | 100–100 |
| Largest Contentful Paint | 2.91 s | 2.72–3.16 s |
| Cumulative Layout Shift | 0.000 | 0.000–0.000 |
| Total Blocking Time | 66 ms | 58–73 ms |

The requested LCP target is 2.50 seconds. 0 of the three lab runs met it. Field INP requires observations from real user interactions on the deployed site.

## External acceptance still required

- Run the release on the intended Vercel domain with Supabase Auth, the production connection pooler and Storage. Verify email links on the target devices and exercise real image uploads.
- Run merchant test-mode transactions through Razorpay Checkout. Validate actual available payment methods, subscription eligibility, recurring mandates, webhook delivery, disputes or late payments, and real test refunds.
- Verify Resend and Supabase SMTP delivery to a controlled mailbox. Confirm Analytics and Search Console against the domain.
- Complete the merchant approval checklist and verify real deliveries. The embedded database and generated photographs support development. Real stock, fees, images, content and approvals belong to the business.
- Review the customer journey with assistive technology and measure field INP after real traffic becomes available. Automated accessibility checks cover specific pages and rules.
