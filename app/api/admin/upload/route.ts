import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { env, local } from "@/lib/env";
import { uuid, insist, Problem } from "@/lib/validation";
import { audit } from "@/lib/admin";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
export async function POST(r: Request) {
  try {
    insist(
      r.headers.get("origin") === new URL(r.url).origin ||
        r.headers.get("origin") === env.NEXT_PUBLIC_SITE_URL,
      "Origin check failed.",
      403,
    );
    const u = await requireUser(true);
    insist(
      Number(r.headers.get("content-length")) < 5500000,
      "File too large.",
    );
    const fd = await r.formData(),
      id = uuid.parse(fd.get("id")),
      file = fd.get("image");
    insist(
      file instanceof File &&
        file.size > 0 &&
        file.size <= 4194304 &&
        ["image/jpeg", "image/png", "image/webp"].includes(file.type),
      "Choose a JPEG, PNG or WebP under 4 MB.",
    );
    const bytes = await sharp(Buffer.from(await file.arrayBuffer()), {
      limitInputPixels: 18000000,
    })
      .rotate()
      .resize({ width: 1500, withoutEnlargement: true })
      .webp({ quality: 83 })
      .toBuffer();
    const name = randomUUID() + ".webp";
    let url: string;
    if (local) {
      const dir = path.resolve(
        process.env.GREENI_DATA_DIR || ".greeni",
        "uploads",
      );
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, name), bytes);
      url = "/api/media/" + name;
    } else {
      const client = createClient(
        env.NEXT_PUBLIC_SUPABASE_URL!,
        env.SUPABASE_SERVICE_ROLE_KEY!,
      );
      const { error } = await client.storage
        .from("product-images")
        .upload(name, bytes, { contentType: "image/webp" });
      insist(!error, "Upload failed.");
      url = client.storage.from("product-images").getPublicUrl(name)
        .data.publicUrl;
    }
    await (
      await db()
    ).transaction(async (t) => {
      const [p] = await t.query<{ name: string }>(
        "select name from products where id=$1 for update",
        [id],
      );
      insist(p, "Product unavailable.");
      await t.query(
        "update product_images set position=position+1 where product_id=$1",
        [id],
      );
      await t.query(
        "insert into product_images(product_id,url,alt) values($1,$2,$3)",
        [id, url, p.name],
      );
      await audit(t, u.id, "upload image", "products", id);
    });
    return Response.json({ url });
  } catch (e) {
    return Response.json(
      { error: e instanceof Problem ? e.message : "Invalid image or request." },
      { status: e instanceof Problem ? e.status : 400 },
    );
  }
}
