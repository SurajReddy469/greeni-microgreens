"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { labels, type Spec } from "@/lib/admin-schema";
import { post } from "./store";
export type PickList = Record<string, { id: string; name: string }[]>;
export function Editor({
  module,
  spec,
  record = {},
  picks,
}: {
  module: string;
  spec: Spec;
  record?: Record<string, unknown>;
  picks: PickList;
}) {
  const router = useRouter(),
    [msg, feedback] = useState(""),
    [busy, working] = useState(false);
  return (
    <form
      className="field-grid"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget,
          fd = new FormData(form);
        const values: Record<string, unknown> = {};
        for (const [k, type] of Object.entries(spec.fields))
          values[k] = type === "bool" ? fd.has(k) : fd.get(k);
        working(true);
        try {
          await post("admin", { ...values, module, id: record.id });
          feedback("Saved.");
          if (!record.id) form.reset();
          router.refresh();
        } catch (e) {
          feedback((e as Error).message);
        } finally {
          working(false);
        }
      }}
    >
      {Object.entries(spec.fields).map(([k, type]) => {
        const v = record[k],
          label = labels[k] || k.replaceAll("_", " "),
          list = picks[type.replace("optional-", "")];
        const text =
          v === null || v === undefined
            ? ""
            : type === "json"
              ? JSON.stringify(v)
              : String(v);
        const required =
          !type.includes("optional") &&
          !["datetime", "nullable", "nullable-money"].includes(type);
        if (type === "bool")
          return (
            <label className="check" key={k}>
              <input
                name={k}
                type="checkbox"
                defaultChecked={
                  v === undefined ? ["active", "demo"].includes(k) : Boolean(v)
                }
              />
              {label}
            </label>
          );
        return (
          <label
            className={["long", "json"].includes(type) ? "full" : ""}
            key={k}
          >
            {label}
            {list ? (
              <select name={k} defaultValue={text} required={required}>
                <option value="">Select…</option>
                {list.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            ) : type.startsWith("enum:") ? (
              <select
                name={k}
                defaultValue={text || type.slice(5).split(",")[0]}
              >
                {type
                  .slice(5)
                  .split(",")
                  .map((o) => (
                    <option key={o}>{o}</option>
                  ))}
              </select>
            ) : type.endsWith("long") || type === "json" ? (
              <textarea name={k} defaultValue={text} required={required} />
            ) : (
              <input
                name={k}
                type={
                  [
                    "money",
                    "nullable-money",
                    "positive",
                    "optional-positive",
                  ].includes(type)
                    ? "number"
                    : "text"
                }
                defaultValue={text}
                required={required}
                placeholder={
                  type === "datetime" ? "YYYY-MM-DDTHH:mm:ss+05:30" : undefined
                }
              />
            )}
          </label>
        );
      })}
      <button className="button primary" disabled={busy}>
        {busy ? "Saving…" : "Save changes"}
      </button>
      <p role="status">{msg}</p>
    </form>
  );
}
export function Upload({ id }: { id: string }) {
  const router = useRouter(),
    [msg, set] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const fd = new FormData(e.currentTarget);
          fd.set("id", id);
          const r = await fetch("/api/admin/upload", {
            method: "POST",
            body: fd,
          });
          const result = await r.json();
          if (!r.ok) throw Error(result.error);
          set("Image uploaded and set as primary.");
          router.refresh();
        } catch (e) {
          set((e as Error).message);
        }
      }}
    >
      <label>
        New primary product image
        <input
          type="file"
          name="image"
          required
          accept="image/jpeg,image/webp,image/png"
        />
      </label>
      <button className="button outline">Upload image</button>
      <p role="status">{msg}</p>
    </form>
  );
}
