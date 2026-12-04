# Hosted staging and launch

## Supabase staging

1. Create a dedicated Supabase project. Use a separate project and credentials for production.
2. Set `GREENI_MODE=staging`, the canonical HTTPS `NEXT_PUBLIC_SITE_URL`, the Supabase project URL, anon or publishable key, server-side service-role key and TLS `DATABASE_URL` in `.env.local` for the trusted migration operator. Use the transaction pooler for hosted application requests. The database account running migrations needs permission to create tables and policies, reference `auth.users` and configure `storage.buckets`.
3. Run `npm run db:migrate -- --demo-seed` against staging. The migration ledger stores checksums and applies each migration once. For production, run `npm run db:migrate` without seed data. The SQL files are also suitable for a Supabase migration workflow. Use one migration workflow per database.
4. In Authentication, enable email/password and email confirmation. Configure SMTP, Site URL and the redirect URLs for `/auth/callback` and `/auth/callback?flow=recovery`. The app uses cookie-backed PKCE sessions and validates the user at the server. Test registration, verification, password recovery and sign-out on the public staging origin.
5. Sign in once with the verified operator account. Run `npm run admin:grant -- operator@example.com` from the trusted environment. This writes a role and an audit entry. Product image uploads pass through the administrator-only endpoint, which checks size and re-encodes JPEG, PNG and WebP as WebP.
6. Keep server credentials in secrets management. Browser code uses the public Supabase and Razorpay identifiers. The server scopes SQL operations to the verified user or administrator. Supabase policies independently restrict direct client reads. The hosted database connection belongs only on the server.

[Supabase server-side authentication](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Razorpay test mode

Set `NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_…`, `RAZORPAY_KEY_SECRET` and a separate `RAZORPAY_WEBHOOK_SECRET`. Set the webhook URL to `https://YOUR-STAGING-DOMAIN/api/webhooks/razorpay`. Subscribe to `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed`, `refund.failed`, `subscription.charged` and `subscription.cancelled`. Use the same webhook signing secret in the app and the Razorpay dashboard.

Checkout reprices current products, validates the configured PIN and coupon, locks stock in a transaction and starts a reservation. The browser opens the hosted Razorpay checkout for the server-created order. Confirmation requires a valid signature and a server-confirmed capture or signed webhook. Each event and payment has a unique database reference. Payment failures remain visible in transaction history and the customer can retry while the order is open.

The maintenance job reconciles pending Razorpay orders and releases expired reservations. A capture arriving after cancellation is marked `needs_review`. Review those transactions in the admin dashboard before arranging fulfilment or a refund. Initiate authorized provider refunds in the merchant dashboard. Webhook updates create or update refund records and mark fully refunded orders.

For eligible recurring billing, create a Razorpay test plan for the full payable amount including delivery and tax. Its configured daily or weekly interval must match the Greeni cycle length. For example, a 28-day cycle maps to a four-week provider plan where supported by the merchant account. Enter the provider plan ID in **Admin → Subscription plans** and set `ENABLE_RECURRING=true`. The checkout discloses 12 billing cycles. Manual renewal is available without a provider subscription. A delivery pause changes the delivery calendar. Cancellation of a recurring subscription calls the provider.

Run successful, declined and abandoned payments, duplicate callbacks, failed and processed refunds, renewals and late events in the actual merchant test account. Confirm UPI, net banking and card availability in that account.

[Razorpay checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) · [Webhook validation](https://razorpay.com/docs/webhooks/validate-test/) · [Subscriptions](https://razorpay.com/docs/payments/subscriptions/integration-guide/)

## Email, analytics and operations

Set `RESEND_API_KEY` and `EMAIL_FROM` for a verified sending domain. The app writes durable email outbox records and sends them with an idempotency key. Failed sends can be retried by maintenance. Supabase authentication emails use its separate SMTP configuration. Send a staging order, enquiry and password recovery to a real test mailbox and verify the links.

Set a strong random `CRON_SECRET`. The supplied `vercel.json` schedules `GET /api/maintenance` every ten minutes. The endpoint expects an `Authorization: Bearer <CRON_SECRET>` header. Select a Vercel plan that supports the interval or schedule that authenticated request from your infrastructure. Monitor undelivered outbox rows, expired reservations, failed webhooks, database backups and captured payments awaiting review.

Set `NEXT_PUBLIC_GA_MEASUREMENT_ID` for approved production analytics and `GOOGLE_SITE_VERIFICATION` for Search Console HTML-tag verification. Check the applicable consent settings before enabling analytics. Submit `/sitemap.xml` in the verified Search Console property. Private sections and development environments carry indexing restrictions. WhatsApp support uses click-to-chat. Automated WhatsApp messaging would require a separately approved Business integration.

## GitHub and Vercel

Create or select the intended private GitHub repository. The source bundle excludes runtime files and secrets. For a newly extracted copy, initialize Git, commit the extracted source, add your repository as `origin` and push the branch. Import that repository into Vercel using the Next.js preset, Node 24, `npm ci` and `npm run build`. Set the environment values from `.env.example` separately for preview and production. Redeploy after changing public build-time variables. Configure the domain and register its exact HTTPS callback and webhook URLs.

Vercel must use external PostgreSQL. The local PGlite adapter is designed for a persistent, single-process development machine. Keep preview deployments on the staging Supabase project and Razorpay test credentials.

[Next.js deployment on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs)

## Production approval

Confirm the real catalogue, images, pack sizes, prices, inventory, subscription quantities, delivery schedules, serviceable PINs, minimum orders and fees. Add or approve production products, zones and plans with their demo flag cleared. Confirm the full address, approved logo, business email, domain, tax treatment, applicable registrations and business-specific policies with the merchant. The initial contact address remains “Opposite KL University, Hyderabad, Telangana” until confirmed.

In **Admin → Website settings**, set `tax_bps` to the merchant-approved rate in basis points. The implementation uses one rate on the discounted merchandise subtotal. If products require distinct rates or taxes on delivery, implement and verify those rules before enabling live commerce. Enter legally reviewed content for each policy under `policy_content`. The object keys are `privacy-policy`, `terms-and-conditions`, `shipping-policy` and `refund-policy`. Each value has this shape:

```json
{"approved": true, "paragraphs": ["First approved paragraph", "Second approved paragraph"]}
```

After fulfilment and financial acceptance testing, set `launch_approved` to JSON `true`, set `GREENI_MODE=production`, configure live-mode merchant credentials, set `ENABLE_LIVE_COMMERCE=true` and redeploy. Production order creation checks the mode, credentials, approval flag and four approved policy records.

## Merchant acceptance evidence

Record the merchant, staging domain, deployed commit, database migration versions, test payment IDs, test refund IDs, actual email deliveries and fulfilment results. Check that account A cannot see account B’s order, address, subscription or review. Exercise the actual Supabase Storage policies and repeated provider events. Monitor real mobile Core Web Vitals after launch.
