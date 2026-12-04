-- Amounts are integer INR paise. Apply in filename order.
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path=public as $$ begin new.updated_at=now(); return new; end $$;

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.profiles for each row execute function public.touch_updated_at();
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references profiles,
  role text not null check(role in ('admin','customer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.user_roles for each row execute function public.touch_updated_at();
alter table public.user_roles enable row level security;

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  label text not null,
  address jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.addresses for each row execute function public.touch_updated_at();
alter table public.addresses enable row level security;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text not null default '',
  image text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.categories for each row execute function public.touch_updated_at();
alter table public.categories enable row level security;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references categories,
  name text not null,
  slug text not null unique,
  sku text not null unique,
  summary text not null,
  description text not null,
  storage text not null default '',
  usage text not null default '',
  nutrition text not null default '',
  featured boolean not null default false,
  active boolean not null default true,
  demo boolean not null default true,
  seo_title text not null default '',
  seo_description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.products for each row execute function public.touch_updated_at();
alter table public.products enable row level security;

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products,
  url text not null,
  alt text not null,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.product_images for each row execute function public.touch_updated_at();
alter table public.product_images enable row level security;

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products,
  sku text not null unique,
  pack text not null,
  price integer not null check(price>=0),
  sale_price integer check(sale_price>=0 and sale_price<=price),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.product_variants for each row execute function public.touch_updated_at();
alter table public.product_variants enable row level security;

create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null unique references product_variants,
  quantity integer not null check(quantity>=0),
  reserved integer not null default 0 check(reserved>=0 and reserved<=quantity),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.inventory for each row execute function public.touch_updated_at();
alter table public.inventory enable row level security;

create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  pin text not null unique check(pin ~ '^[1-9][0-9]{5}$'),
  area text not null,
  city text not null default 'Hyderabad',
  charge integer not null check(charge>=0),
  minimum integer not null check(minimum>=0),
  "window" text not null,
  active boolean not null default false,
  demo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.delivery_zones for each row execute function public.touch_updated_at();
alter table public.delivery_zones enable row level security;

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  kind text not null check(kind in ('fixed','percent')),
  amount integer not null check(amount>0 and (kind!='percent' or amount<=100)),
  minimum integer not null default 0 check(minimum>=0),
  cap integer check(cap>=0),
  expires_at timestamptz,
  usage_limit integer check(usage_limit>0),
  per_customer integer check(per_customer>0),
  product_id uuid references products,
  category_id uuid references categories,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.coupons for each row execute function public.touch_updated_at();
alter table public.coupons enable row level security;

create table public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references profiles,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.carts for each row execute function public.touch_updated_at();
alter table public.carts enable row level security;

create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references carts on delete cascade,
  variant_id uuid not null references product_variants,
  quantity integer not null check(quantity>0),
  unique(cart_id,variant_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.cart_items for each row execute function public.touch_updated_at();
alter table public.cart_items enable row level security;

create table public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null,
  price integer not null check(price>0),
  frequency_days integer[] not null,
  packs integer not null check(packs>0),
  days integer not null default 28 check(days>0),
  benefits text not null,
  provider_plan text,
  active boolean not null default true,
  demo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.subscription_plans for each row execute function public.touch_updated_at();
alter table public.subscription_plans enable row level security;

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  plan_id uuid not null references subscription_plans,
  plan_snapshot jsonb not null,
  address jsonb not null,
  frequency integer not null check(frequency>0),
  starts date not null,
  status text not null default 'pending',
  billing text not null default 'manual',
  provider_id text unique,
  request text,
  next_renewal date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.subscriptions for each row execute function public.touch_updated_at();
alter table public.subscriptions enable row level security;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles,
  request_id uuid not null unique,
  email text not null,
  address jsonb not null,
  status text not null default 'Pending Payment',
  subtotal integer not null check(subtotal>=0),
  discount integer not null check(discount>=0),
  tax integer not null check(tax>=0),
  delivery integer not null check(delivery>=0),
  total integer not null check(total=subtotal-discount+tax+delivery and total>=0),
  tracking_hash text not null unique,
  provider_order text unique,
  subscription_id uuid references subscriptions,
  mode text not null,
  expires_at timestamptz not null default (now()+interval '20 minutes'),
  delivery_window text not null,
  cancellation_requested boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.orders for each row execute function public.touch_updated_at();
alter table public.orders enable row level security;

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders,
  variant_id uuid references product_variants,
  name text not null,
  pack text not null,
  quantity integer not null check(quantity>0),
  price integer not null check(price>=0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.order_items for each row execute function public.touch_updated_at();
alter table public.order_items enable row level security;

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders,
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.order_status_history for each row execute function public.touch_updated_at();
alter table public.order_status_history enable row level security;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders,
  provider_payment text not null unique,
  amount integer not null check(amount>=0),
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.payments for each row execute function public.touch_updated_at();
alter table public.payments enable row level security;

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders,
  payment_id uuid not null references payments,
  provider_refund text not null unique,
  amount integer not null check(amount>0),
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.refunds for each row execute function public.touch_updated_at();
alter table public.refunds enable row level security;

create table public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_event text not null unique,
  event text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.payment_webhook_events for each row execute function public.touch_updated_at();
alter table public.payment_webhook_events enable row level security;

create table public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references coupons,
  order_id uuid not null unique references orders,
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.coupon_redemptions for each row execute function public.touch_updated_at();
alter table public.coupon_redemptions enable row level security;

create table public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants,
  order_id uuid not null references orders,
  quantity integer not null check(quantity>0),
  status text not null check(status in ('held','released','consumed')),
  unique(variant_id,order_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.inventory_reservations for each row execute function public.touch_updated_at();
alter table public.inventory_reservations enable row level security;

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references product_variants,
  delta integer not null,
  reason text not null,
  order_id uuid references orders,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.inventory_movements for each row execute function public.touch_updated_at();
alter table public.inventory_movements enable row level security;

create table public.subscription_deliveries (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references subscriptions,
  scheduled date not null,
  status text not null default 'Scheduled',
  unique(subscription_id,scheduled),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.subscription_deliveries for each row execute function public.touch_updated_at();
alter table public.subscription_deliveries enable row level security;

create table public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references subscriptions,
  payment_id uuid not null unique references payments,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.subscription_payments for each row execute function public.touch_updated_at();
alter table public.subscription_payments enable row level security;

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  product_id uuid not null references products,
  rating integer not null check(rating between 1 and 5),
  body text not null,
  approved boolean not null default false,
  unique(user_id,product_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.reviews for each row execute function public.touch_updated_at();
alter table public.reviews enable row level security;

create table public.blog_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.blog_categories for each row execute function public.touch_updated_at();
alter table public.blog_categories enable row level security;

create table public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references blog_categories,
  slug text not null unique,
  title text not null,
  summary text not null,
  body text not null,
  image text not null,
  author text not null,
  published boolean not null default false,
  published_at timestamptz,
  seo_title text not null default '',
  seo_description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.blog_posts for each row execute function public.touch_updated_at();
alter table public.blog_posts enable row level security;

create table public.workshops (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  starts_at timestamptz,
  price integer check(price>=0),
  capacity integer check(capacity>=0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.workshops for each row execute function public.touch_updated_at();
alter table public.workshops enable row level security;

create table public.workshop_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text not null default '',
  details jsonb not null,
  status text not null default 'New',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.workshop_enquiries for each row execute function public.touch_updated_at();
alter table public.workshop_enquiries enable row level security;

create table public.bulk_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text not null default '',
  details jsonb not null,
  status text not null default 'New',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.bulk_enquiries for each row execute function public.touch_updated_at();
alter table public.bulk_enquiries enable row level security;

create table public.contact_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text not null default '',
  details jsonb not null,
  status text not null default 'New',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.contact_enquiries for each row execute function public.touch_updated_at();
alter table public.contact_enquiries enable row level security;

create table public.newsletter_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.newsletter_subscribers for each row execute function public.touch_updated_at();
alter table public.newsletter_subscribers enable row level security;

create table public.site_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.site_settings for each row execute function public.touch_updated_at();
alter table public.site_settings enable row level security;

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles,
  action text not null,
  entity text not null,
  record_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.admin_audit_logs for each row execute function public.touch_updated_at();
alter table public.admin_audit_logs enable row level security;

create table public.rate_limits (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  hits integer not null default 1,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.rate_limits for each row execute function public.touch_updated_at();
alter table public.rate_limits enable row level security;

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  recipient text not null,
  subject text not null,
  body text not null,
  sent_at timestamptz,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.email_outbox for each row execute function public.touch_updated_at();
alter table public.email_outbox enable row level security;
create index on public.user_roles(user_id);
create index on public.addresses(user_id);
create index on public.products(category_id);
create index on public.product_images(product_id);
create index on public.product_variants(product_id);
create index on public.inventory(variant_id);
create index on public.coupons(product_id);
create index on public.coupons(category_id);
create index on public.carts(user_id);
create index on public.cart_items(cart_id);
create index on public.cart_items(variant_id);
create index on public.subscriptions(user_id);
create index on public.subscriptions(plan_id);
create index on public.orders(user_id);
create index on public.orders(subscription_id);
create index on public.order_items(order_id);
create index on public.order_items(variant_id);
create index on public.order_status_history(order_id);
create index on public.payments(order_id);
create index on public.refunds(order_id);
create index on public.refunds(payment_id);
create index on public.coupon_redemptions(coupon_id);
create index on public.coupon_redemptions(order_id);
create index on public.inventory_reservations(variant_id);
create index on public.inventory_reservations(order_id);
create index on public.inventory_movements(variant_id);
create index on public.inventory_movements(order_id);
create index on public.subscription_deliveries(subscription_id);
create index on public.subscription_payments(subscription_id);
create index on public.subscription_payments(payment_id);
create index on public.reviews(user_id);
create index on public.reviews(product_id);
create index on public.blog_posts(category_id);
create index on public.admin_audit_logs(actor_id);
create index on orders(status,expires_at);
create index on orders(created_at);
create index on email_outbox(created_at) where sent_at is null;


create table cart_merges(id uuid primary key default gen_random_uuid(),user_id uuid not null references profiles,merge_key uuid not null,created_at timestamptz not null default now(),unique(user_id,merge_key));
alter table cart_merges enable row level security;
