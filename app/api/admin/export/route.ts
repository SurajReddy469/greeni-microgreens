import { requireUser } from "@/lib/auth";
import { rows } from "@/lib/db";
import { Problem } from "@/lib/validation";
export async function GET(req: Request) {
  try {
    const u = await requireUser(true),
      term = (new URL(req.url).searchParams.get("q") || "").slice(0, 100);
    const list = await rows(
      "select id,email,status,total,created_at from orders d where to_jsonb(d)::text ilike $1 order by created_at desc",
      ["%" + term + "%"],
    );
    await rows(
      "insert into admin_audit_logs(actor_id,action,entity,details) values($1,'export','orders',$2)",
      [u.id, JSON.stringify({ count: list.length })],
    );
    const cell = (v: unknown) =>
      '"' +
      String(v)
        .replace(/^[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    return new Response(
      [
        "id,email,status,total_paise,created_at",
        ...list.map((r) =>
          [r.id, r.email, r.status, r.total, r.created_at].map(cell).join(","),
        ),
      ].join("\r\n"),
      {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": 'attachment; filename="greeni-orders.csv"',
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (e) {
    return new Response(null, {
      status: e instanceof Problem ? e.status : 500,
    });
  }
}
