import { webhook } from "@/lib/payments";
import { Problem } from "@/lib/validation";
export async function POST(r: Request) {
  try {
    const raw = await r.text();
    if (raw.length > 262144) return new Response(null, { status: 413 });
    await webhook(
      r.headers.get("x-razorpay-event-id") || "",
      raw,
      r.headers.get("x-razorpay-signature") || "",
    );
    return Response.json({ received: true });
  } catch (e) {
    return Response.json(
      { error: "Webhook could not be processed." },
      { status: e instanceof Problem ? e.status : 500 },
    );
  }
}
