import { z } from "zod";
const schema = z.object({
  GREENI_MODE: z
    .enum(["development", "staging", "production"])
    .default("development"),
  NEXT_PUBLIC_SITE_URL: z
    .url()
    .default(
      process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}`
          : "http://localhost:3000",
    ),
  DATABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  NEXT_PUBLIC_RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  ENABLE_LIVE_COMMERCE: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
});
export const env = schema.parse(process.env);
export const local = !env.DATABASE_URL;
export const demo = env.GREENI_MODE !== "production";
export const gateway = Boolean(
  env.NEXT_PUBLIC_RAZORPAY_KEY_ID &&
  env.RAZORPAY_KEY_SECRET &&
  env.RAZORPAY_WEBHOOK_SECRET,
);
export function validateConfig() {
  if ((!demo || env.GREENI_MODE === "staging") && local)
    throw Error("Configure the hosted database and Supabase Authentication.");
  if (
    !local &&
    !(
      env.NEXT_PUBLIC_SUPABASE_URL &&
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      env.SUPABASE_SERVICE_ROLE_KEY
    )
  )
    throw Error("Incomplete Supabase configuration.");
  const keys = [
    env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
    env.RAZORPAY_KEY_SECRET,
    env.RAZORPAY_WEBHOOK_SECRET,
  ].filter(Boolean);
  if (keys.length && keys.length !== 3)
    throw Error("Configure all Razorpay credentials together.");
  if (
    gateway &&
    !env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.startsWith(
      demo ? "rzp_test_" : "rzp_live_",
    )
  )
    throw Error("Payment key mode does not match application mode.");
  if (!local && !env.NEXT_PUBLIC_SITE_URL.startsWith("https://"))
    throw Error("Hosted deployments require a canonical HTTPS URL.");
  if (Boolean(env.RESEND_API_KEY) !== Boolean(env.EMAIL_FROM))
    throw Error("Configure both Resend credentials and sender.");
}
export function assertCommerce() {
  validateConfig();
  if (!demo && (!gateway || env.ENABLE_LIVE_COMMERCE !== "true"))
    throw Error("Live ordering is awaiting merchant approval.");
  if (!local && !gateway)
    throw Error("Test payment credentials are required on hosted staging.");
}
