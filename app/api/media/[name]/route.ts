import { local } from "@/lib/env";
import { readFile } from "node:fs/promises";
import path from "node:path";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  if (!local || !/^([0-9a-f-]{36})\.webp$/.test(name))
    return new Response(null, { status: 404 });
  try {
    const b = await readFile(
      path.resolve(process.env.GREENI_DATA_DIR || ".greeni", "uploads", name),
    );
    return new Response(new Uint8Array(b), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public,max-age=31536000,immutable",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
