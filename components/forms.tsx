"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { post, useCart } from "./store";
export type Field = {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: string[];
  value?: string;
  placeholder?: string;
  min?: number;
  max?: number;
};
export function ActionForm({
  op,
  fields = [],
  button,
  success = "Saved.",
  extra = {},
  to,
  inline = false,
  refresh = false,
}: {
  op: string;
  fields?: Field[];
  button: string;
  success?: string;
  extra?: Record<string, unknown>;
  to?: string;
  inline?: boolean;
  refresh?: boolean;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<Record<string, string | boolean>>();
  const [msg, setMsg] = useState(""),
    [error, setError] = useState(false);
  const router = useRouter();
  return (
    <form
      className={"action-form " + (inline ? "inline-form" : "")}
      onSubmit={handleSubmit(async (data) => {
        setMsg("");
        try {
          const result = await post<{ message?: string }>(op, {
            ...data,
            ...extra,
          });
          if (op === "logout") {
            localStorage.removeItem("greeni-cart-owner");
            useCart.getState().clear();
          }
          setError(false);
          setMsg(result.message || success);
          if (!refresh) reset();
          if (to) router.push(to);
          if (refresh || to) router.refresh();
        } catch (e) {
          setError(true);
          setMsg((e as Error).message);
        }
      })}
    >
      {fields.map((f) =>
        f.type === "checkbox" ? (
          <label key={f.name} className="check">
            <input
              type="checkbox"
              required={f.required !== false}
              {...register(f.name)}
            />
            {f.label}
          </label>
        ) : (
          <label key={f.name}>
            {f.label}
            {f.type === "textarea" ? (
              <textarea
                {...register(f.name)}
                rows={3}
                defaultValue={f.value}
                required={f.required !== false}
                maxLength={4000}
              />
            ) : f.options ? (
              <select
                {...register(f.name)}
                defaultValue={f.value}
                required={f.required !== false}
              >
                {f.options.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            ) : (
              <input
                type={f.type || "text"}
                {...register(f.name)}
                defaultValue={f.value}
                min={f.min}
                max={f.max}
                required={f.required !== false}
                placeholder={f.placeholder}
                autoComplete={
                  f.type === "password"
                    ? op === "login"
                      ? "current-password"
                      : "new-password"
                    : f.type === "email"
                      ? "email"
                      : undefined
                }
              />
            )}
          </label>
        ),
      )}
      <button className="button primary" disabled={isSubmitting}>
        {isSubmitting ? "Please wait…" : button}
        <ArrowRight size={16} />
      </button>
      {msg && (
        <p className={error ? "feedback error" : "feedback"} role="status">
          {msg}
        </p>
      )}
    </form>
  );
}
export function Newsletter() {
  return (
    <section className="newsletter">
      <div className="wrap newsletter-in">
        <div>
          <h2>Stay Fresh. Stay Green.</h2>
          <p>Growing notes, recipes and news from the farm.</p>
        </div>
        <ActionForm
          op="newsletter"
          button="Subscribe"
          fields={[
            {
              name: "email",
              label: "Email address",
              type: "email",
              placeholder: "Your email address",
            },
            {
              name: "consent",
              label: "I agree to receive the Greeni newsletter.",
              type: "checkbox",
            },
          ]}
          success="Thank you for subscribing."
          inline
        />
      </div>
    </section>
  );
}
