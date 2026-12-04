# Greeni Microgreens

A Next.js App Router shop for a Hyderabad microgreens farm. The application includes a 14-product development catalogue, three subscription plans, account management, a farm administration dashboard and PostgreSQL migrations. All prices are stored in paise.

## Run the local shop

Use Node.js 24 LTS and npm. From the folder containing this README, run:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000**. The first request initializes the embedded PostgreSQL-compatible PGlite database in `.greeni/`. Local records persist across restarts. Keep one application process per local data directory. The hosted configuration uses Supabase PostgreSQL and Auth.

## Try an order

1. Open **Shop**, choose a pack and add it to the bag.
2. Use the illustrative Hyderabad PIN **500089** at checkout. The seed delivery charge is ₹40. **GROW10** applies a 10% discount to qualifying shop baskets of ₹250 or more, up to ₹100.
3. Enter development customer details and accept the displayed terms. **Reserve test order** creates the order and stock reservation.
4. **Confirm simulated payment** records the local simulation. The receipt includes an order reference. Signed-in customers can open their order timeline from **My account**. Guest tracking uses a private email link.

The seeded Individual, Couple and Family plans cost ₹999, ₹1,799 and ₹2,999 respectively. Each sample cycle is 28 days. Plan settings control the available frequencies and number of packs. The sample prices, stock, delivery PIN, images and tax settings require approval before launch.

## Accounts and local email

Use **Create an account** with an email you control. Local registration, verification, sign-in and password reset use the development identity adapter. Passwords are salted and hashed with scrypt. Verification and recovery tokens are single-use. The email outbox also holds local receipts, private tracking links and enquiry acknowledgements.

For a local email preview, stop the development server, run the command below, then restart the server and open the verification or tracking link. The operator preview contains private links. Keep its output on your own machine.

```sh
npm run email:preview
```

For administration, register and verify the account first. With the local development server stopped, run the following command, then restart it and sign in. In hosted mode the same CLI uses the configured database and checks the Supabase email verification record.

```sh
npm run admin:grant -- your-verified-address@example.com
```

**/admin** provides catalogue editing, primary image uploads, category and pack management, inventory adjustments, order fulfilment, subscriber requests, delivery schedules, coupons, delivery zones, article publishing, workshop listings, enquiry handling, settings and audit history. Create a product, create its pack under **Product packs**, then record starting stock under **Inventory**. Archive a product by clearing **Active**.

## Source map

| Location | Contents |
| --- | --- |
| `app/` | Storefront, shopping, authentication, customer and admin routes, metadata and HTTP handlers |
| `components/` | Navigation, shopping bag, checkout, gallery, forms, reusable UI and admin editors |
| `lib/` | Pricing, inventory, subscriptions, identity, authorization, payment processing and email |
| `supabase/` | Ordered PostgreSQL migrations, access policies, Storage bucket configuration and illustrative seed |
| `public/logos/` | Original horizontal, vertical, icon-only and white SVG marks. The favicon is in `app/icon.svg` |
| `public/images/` | Optimized generated photographs for development. See `credits.md` for provenance |
| `tests/` | Database, payment, authorization and browser tests |
| `docs/` | Implementation overview, deployment instructions and verification record |

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser suite starts its own production server and isolated sample database on port 3179. An installed Chromium executable can be selected with `CHROMIUM_PATH`. Test accounts are provisioned with random passwords in the isolated test workspace. The repository contains no production admin credential.

See [deployment and merchant configuration](docs/deployment.md) and the [verification record](docs/verification.md).
