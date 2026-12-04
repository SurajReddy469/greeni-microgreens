# Greeni implementation plan

1. Establish strict Next.js App Router, reusable layout primitives, tokens, a seed catalogue and PostgreSQL tables. Use the same relational data model for the local development database and Supabase.
2. Build the homepage, filtered catalogue, product details, plans, articles and enquiry forms. Reuse catalogue data across discovery and checkout.
3. Calculate INR totals on the server, reserve inventory inside database transactions and handle independent payment confirmations.
4. Add authenticated account management, protected operational tools and audited editing.
5. Exercise local workflows, run quality checks, then document the remaining provider and merchant acceptance tests.

## Relationships

A profile owns addresses, a cart, subscriptions and orders. Categories group products. Variants own inventory, reservations and movement history. Orders snapshot items, delivery addresses, discounts and amounts. Payments and refunds reference orders. Plans define subscription fulfilment. A subscription links its owner, renewal orders and scheduled deliveries. Customer messages, articles, newsletter consent and site configuration live in separate tables.

## Interface system

Cream paper, forest-green type, sage borders and lime accents. Use Playfair Display for editorial headlines, DM Sans for labels, body text and controls, and a two-leaf sprout for the brand mark. Shared components cover the sticky header, product card, price display, gallery, catalogue filters, form controls, status feedback, accessible navigation and responsive tables. Keep sample data visible as illustrative content wherever it can affect a buying decision.

## Type and image delivery

The display type uses Playfair Display outlines and the body uses DM Sans outlines, sourced from the Fontsource variable packages at version 5.3.0. The self-hosted WOFF2 files are compact English-language subsets. The display faces use fixed weight instances and the body retains its weight axis. The small italic subset supplies the homepage headline. The embedded subset family names have been changed. Both upstream SIL Open Font Licenses are included in `app/fonts/`. Next.js font optimization serves the files with local fallbacks.

The homepage preloads responsive AVIF crops, reserves the hero image dimensions, and serves the other catalogue photography through Next.js Image. The shop has its own loading grid. Mobile layouts use a native modal navigation and a separate shopping bag drawer.
