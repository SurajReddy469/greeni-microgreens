import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const password = () =>
  JSON.parse(readFileSync(".greeni-e2e-fixtures/user.json", "utf8"))
    .password as string;
async function login(p: Page, name = "buyer") {
  await p.goto("/login");
  await p.getByLabel("Email address").fill(name + "@example.test");
  await p.getByLabel("Password", { exact: true }).fill(password());
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(p).toHaveURL(/account/);
}
test("catalogue URL, product details, persisted bag, PIN and guest checkout", async ({
  page: p,
}) => {
  await p.goto("/shop?category=fresh-microgreens&q=Radish");
  await expect(
    p.getByRole("heading", { name: "Radish Microgreens" }),
  ).toBeVisible();
  await p.getByRole("link", { name: "View details", exact: true }).click();
  await p.getByLabel("Delivery PIN code").fill("500089");
  await p.getByRole("button", { name: "Check", exact: true }).click();
  await expect(
    p.getByRole("status").filter({ hasText: "Development estimate" }),
  ).toBeVisible();
  await p.getByRole("button", { name: "Add to cart", exact: true }).click();
  await p.goto("/cart");
  await p.reload();
  await expect(
    p.getByText("Radish Microgreens", { exact: true }).first(),
  ).toBeVisible();
  await p.getByRole("link", { name: "Proceed to checkout" }).click();
  await p.getByLabel("Email address").fill("guest@example.test");
  await delivery(p);
  await p.getByLabel("Delivery PIN", { exact: true }).fill("111111");
  await expect(
    p.getByRole("status").filter({ hasText: "unavailable" }),
  ).toBeVisible();
  await p.getByLabel("Delivery PIN", { exact: true }).fill("500089");
  await p.getByRole("button", { name: "Reserve test order" }).click();
  await p.getByRole("button", { name: "Confirm simulated payment" }).click();
  await expect(p).toHaveURL(/order-success/);
});
async function delivery(p: Page) {
  await p.getByLabel("Full name").fill("Test Buyer");
  await p.getByLabel("Mobile number", { exact: true }).fill("9000000000");
  await p.getByLabel("Street address").fill("Test delivery street");
  await p.getByLabel("Delivery PIN", { exact: true }).fill("500089");
  await p.getByRole("checkbox").check();
}
test("email registration produces verification notice and protects admin operations", async ({
  page: p,
}) => {
  await p.goto("/register");
  await p.getByLabel("Your name").fill("Registration test");
  await p
    .getByLabel("Email address")
    .fill("new-" + Date.now() + "@example.test");
  await p.getByLabel("Password (at least 10 characters)").fill(password());
  await p.getByRole("button", { name: "Create an account" }).click();
  await expect(p.getByRole("status")).toContainText("secure link");
  await login(p);
  await p.goto("/admin");
  await expect(
    p.getByRole("heading", { name: "Administrator access required" }),
  ).toBeVisible();
  const r = await p.request.post("/api/store/admin", {
    headers: { Origin: "http://127.0.0.1:3179" },
    data: { module: "coupons" },
  });
  expect(r.status()).toBe(403);
});
test("authenticated subscription purchase and delivery pause request", async ({
  page: p,
}) => {
  await login(p);
  await p.goto("/subscriptions/individual");
  await p
    .getByLabel("Start date")
    .fill(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  await delivery(p);
  await p.getByRole("button", { name: "Reserve test order" }).click();
  await p.getByRole("button", { name: "Confirm simulated payment" }).click();
  await expect(p).toHaveURL(/order-success/);
  await p.goto("/account/subscriptions");
  await p.getByRole("button", { name: "Submit request" }).first().click();
  await expect(
    p.getByText("Request pending: pause deliveries").first(),
  ).toBeVisible();
});
test("admin can search stock and audit an adjustment", async ({ page: p }) => {
  await login(p, "admin");
  await p.goto("/admin/inventory?q=GR-001-A");
  await p.locator("details.record summary").first().click();
  await p.getByLabel("Stock adjustment").fill("2");
  await p.getByLabel("Reason", { exact: true }).fill("Browser stock count");
  await p.getByRole("button", { name: "Adjust stock" }).click();
  await expect(p.getByRole("status")).toContainText("Saved");
  await p.goto("/admin/movements?q=Browser+stock+count");
  await expect(
    p.getByText("Browser stock count", { exact: true }).first(),
  ).toBeVisible();
});

test("public sitemap, newsletter and enquiries persist through the admin dashboard", async ({
  page: p,
}) => {
  for (const route of [
    "/about",
    "/workshops",
    "/subscriptions",
    "/bulk-orders",
    "/blog",
    "/blog/what-are-microgreens",
    "/contact",
    "/faq",
    "/privacy-policy",
    "/terms-and-conditions",
    "/shipping-policy",
    "/refund-policy",
    "/order-tracking",
    "/sitemap.xml",
    "/robots.txt",
  ]) {
    const r = await p.request.get(route);
    expect(r.status(), route).toBe(200);
  }
  const email = "acceptance@example.test";
  const send = (op: string, data: object) =>
    p.request.post("/api/store/" + op, {
      headers: { Origin: "http://127.0.0.1:3179" },
      data,
    });
  for (const op of ["contact", "workshop"])
    expect(
      (
        await send(op, {
          name: "Acceptance grower",
          email,
          phone: "9000000000",
          message: "Please send information about farm deliveries.",
        })
      ).ok(),
    ).toBe(true);
  expect(
    (
      await send("bulk", {
        name: "Acceptance grower",
        email,
        phone: "9000000000",
        business: "Test kitchen",
        type: "Restaurant",
        location: "Hyderabad",
        varieties: "Radish",
        quantity: "1kg",
        frequency: "Weekly",
      })
    ).ok(),
  ).toBe(true);
  expect((await send("newsletter", { email, consent: true })).ok()).toBe(true);
  await login(p, "admin");
  await p.goto("/admin");
  await expect(
    p.getByRole("heading", { name: "Sales activity" }),
  ).toBeVisible();
  for (const route of [
    "/admin",
    "/admin/products",
    "/admin/categories",
    "/admin/orders",
    "/admin/customers",
    "/admin/subscriptions",
    "/admin/inventory",
    "/admin/coupons",
    "/admin/reviews",
    "/admin/delivery-zones",
    "/admin/blog",
    "/admin/workshops",
    "/admin/settings",
  ]) {
    const r = await p.request.get(route);
    expect(r.status(), route).toBe(200);
    expect(await r.text()).not.toContain("NEXT_HTTP_ERROR_FALLBACK;500");
  }
  for (const mod of [
    "enquiries",
    "workshop-enquiries",
    "contact-enquiries",
    "newsletter",
  ]) {
    await p.goto("/admin/" + mod + "?q=" + email);
    await expect(p.locator("details.record summary").first()).toBeVisible();
  }
});
test("guest bag merges once on sign-in and follows the account across browser contexts", async ({
  page: p,
  browser,
}) => {
  await p.goto("/shop/radish-microgreens");
  await p.getByRole("button", { name: "Add to cart", exact: true }).click();
  await p.getByRole("link", { name: /Shopping bag, 1 items/ }).click();
  await expect(
    p.getByRole("dialog").getByText("Radish Microgreens", { exact: true }),
  ).toBeVisible();
  await p.getByRole("link", { name: "View shopping bag" }).click();
  await login(p);
  await p.goto("/cart");
  await expect(
    p.getByText("Radish Microgreens", { exact: true }).first(),
  ).toBeVisible();
  const other = await browser.newContext({ baseURL: "http://127.0.0.1:3179" });
  try {
    const second = await other.newPage();
    await login(second);
    await second.goto("/cart");
    await expect(
      second.getByText("Radish Microgreens", { exact: true }).first(),
    ).toBeVisible();
    await expect(second.locator(".stepper span")).toHaveText("1");
  } finally {
    await other.close();
  }
});
