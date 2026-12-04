import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("homepage accessibility, responsive bounds and navigation", async ({
  page: p,
  isMobile,
}) => {
  await p.goto("/");
  await expect(
    p.getByRole("heading", { name: "Small Greens. Big Nutrition." }),
  ).toBeVisible();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  if (process.env.QA_CAPTURE_DIR) {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path:
        process.env.QA_CAPTURE_DIR +
        "/" +
        (isMobile ? "mobile" : "desktop") +
        ".png",
    });
  }
  const a = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(a.violations).toEqual([]);
  if (isMobile) {
    await p.getByRole("button", { name: "Open navigation" }).click();
    await p
      .getByRole("navigation", { name: "Mobile navigation" })
      .getByRole("link", { name: "Shop", exact: true })
      .click();
    await expect(p).toHaveURL(/shop/);
    await p.goto("/shop/broccoli-microgreens");
    await p.getByRole("button", { name: "Add to cart", exact: true }).click();
    await p.goto("/checkout");
    await expect(p.getByLabel("Delivery PIN", { exact: true })).toBeVisible();
    await p.getByLabel("Email address").fill("mobile@example.test");
    await p.getByLabel("Full name").fill("Mobile test");
    await p.getByLabel("Mobile number", { exact: true }).fill("9000000000");
    await p.getByLabel("Street address").fill("Test street in Hyderabad");
    await p.getByLabel("Delivery PIN", { exact: true }).fill("500089");
    await p.getByRole("checkbox").check();
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await p.getByRole("button", { name: "Reserve test order" }).click();
    await p.getByRole("button", { name: "Confirm simulated payment" }).click();
    await expect(p).toHaveURL(/order-success/);
  }
});
