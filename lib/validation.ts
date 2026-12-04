import { z } from "zod";
export const email = z.email().trim().toLowerCase().max(254);
export const uuid = z.uuid();
export const short = z.string().trim().min(1).max(180);
export const pin = z
  .string()
  .regex(/^[1-9]\d{5}$/, "Enter a six-digit Indian PIN code.");
export const phone = z
  .string()
  .trim()
  .regex(/^(?:\+91[ -]?)?[6-9]\d{9}$/, "Enter a valid Indian mobile number.");
export const address = z.object({
  name: short,
  phone,
  line: z.string().trim().min(5).max(500),
  city: short,
  pin,
  instructions: z.string().max(500).default(""),
});
export const basket = z
  .array(
    z.object({ variant_id: uuid, quantity: z.number().int().min(1).max(999) }),
  )
  .max(80)
  .refine(
    (v) => new Set(v.map((i) => i.variant_id)).size === v.length,
    "Duplicate pack in cart.",
  );
export const checkout = z.object({
  items: basket,
  email,
  address,
  coupon: z.string().trim().toUpperCase().max(50).default(""),
  terms: z.literal(true),
  request_id: uuid,
  plan_id: uuid.optional(),
  starts: z.iso.date().optional(),
  frequency: z.number().int().positive().optional(),
  renew_id: uuid.optional(),
  recurring: z.boolean().default(false),
});
export type Checkout = z.infer<typeof checkout>;
export const message = z.string().trim().min(3).max(4000);
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function insist(
  condition: unknown,
  message: string,
  status = 400,
): asserts condition {
  if (!condition) throw new Problem(message, status);
}
