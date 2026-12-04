import { rows } from "./db";
import { demo } from "./env";
import type { Product, Category, Plan, Article } from "./types";
export async function products() {
  return rows<Product>(
    `select distinct on(p.id) p.*,c.name category,c.slug category_slug,v.id variant_id,v.pack,coalesce(v.sale_price,v.price) price,i.quantity-i.reserved available,coalesce((select url from product_images pi where pi.product_id=p.id order by position,id limit 1),c.image) image from products p join categories c on c.id=p.category_id join product_variants v on v.product_id=p.id join inventory i on i.variant_id=v.id where p.active and ($1 or not p.demo) order by p.id,v.price,v.id`,
    [demo],
  );
}
export function categories() {
  return rows<Category>("select * from categories order by created_at,id");
}
export function plans() {
  return rows<Plan>(
    "select * from subscription_plans where active and ($1 or not demo) order by price",
    [demo],
  );
}
export function articles() {
  return rows<Article>(
    "select b.*,c.name category from blog_posts b join blog_categories c on c.id=b.category_id where published and published_at<=now() order by published_at desc,b.id",
  );
}
