-- Supabase-specific roles, identity, and Storage. Only apply on Supabase.
alter table profiles add constraint profiles_auth_fk foreign key(id) references auth.users(id) on delete cascade;
revoke all on profiles, user_roles, addresses, categories, products, product_images, product_variants, inventory, delivery_zones, coupons, carts, cart_items, subscription_plans, subscriptions, orders, order_items, order_status_history, payments, refunds, payment_webhook_events, coupon_redemptions, inventory_reservations, inventory_movements, subscription_deliveries, subscription_payments, reviews, blog_categories, blog_posts, workshops, workshop_enquiries, bulk_enquiries, contact_enquiries, newsletter_subscribers, site_settings, admin_audit_logs, rate_limits, email_outbox, cart_merges from anon, authenticated;
grant select on profiles to authenticated;
create policy own_read on profiles for select to authenticated using (id=auth.uid());
grant select on addresses to authenticated;
create policy own_read on addresses for select to authenticated using (user_id=auth.uid());
grant select on orders to authenticated;
create policy own_read on orders for select to authenticated using (user_id=auth.uid());
grant select on subscriptions to authenticated;
create policy own_read on subscriptions for select to authenticated using (user_id=auth.uid());
grant select on reviews to authenticated;
create policy own_read on reviews for select to authenticated using (user_id=auth.uid() or approved);
grant select on order_items to authenticated;
create policy own_read on order_items for select to authenticated using (exists(select 1 from orders o where o.id=order_id and o.user_id=auth.uid()));
grant select on payments to authenticated;
create policy own_read on payments for select to authenticated using (exists(select 1 from orders o where o.id=order_id and o.user_id=auth.uid()));
grant select on subscription_deliveries to authenticated;
create policy own_read on subscription_deliveries for select to authenticated using (exists(select 1 from subscriptions s where s.id=subscription_id and s.user_id=auth.uid()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('product-images','product-images',true,4194304,array['image/webp']) on conflict(id) do nothing;
-- Image writes go through the server's administrator-only re-encoding endpoint.
