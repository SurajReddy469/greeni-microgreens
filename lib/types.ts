export type Product = {
  id: string;
  variant_id: string;
  name: string;
  slug: string;
  summary: string;
  description: string;
  category: string;
  category_slug: string;
  image: string;
  pack: string;
  price: number;
  available: number;
  storage: string;
  usage: string;
  nutrition: string;
  featured: boolean;
  created_at: string;
  demo: boolean;
  seo_title: string;
  seo_description: string;
};
export type Plan = {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  packs: number;
  days: number;
  frequency_days: number[];
  benefits: string;
  demo: boolean;
};
export type Article = {
  id: string;
  title: string;
  slug: string;
  category: string;
  body: string;
  summary: string;
  image: string;
  author: string;
  published_at: string;
  seo_title: string;
  seo_description: string;
};
export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
};
export type CartItem = { variant_id: string; quantity: number };
export type User = { id: string; email: string; name: string; admin: boolean };
export type Address = {
  name: string;
  phone: string;
  line: string;
  city: string;
  pin: string;
  instructions: string;
};
export const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(paise / 100);
export const lifecycle = [
  "Pending Payment",
  "Payment Confirmed",
  "Order Confirmed",
  "Preparing",
  "Packed",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
  "Refunded",
] as const;
