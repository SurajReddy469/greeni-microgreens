import { expect, request } from "@playwright/test";
export default async function waitForCatalogue() {
  const client = await request.newContext({ baseURL: "http://127.0.0.1:3179" });
  try {
    await expect
      .poll(
        async () => {
          try {
            const response = await client.get("/shop?q=Radish");
            return (
              response.ok() &&
              (await response.text()).includes("Radish Microgreens")
            );
          } catch {
            return false;
          }
        },
        {
          timeout: 25000,
          intervals: [250, 500, 1000],
          message:
            "The production server must render the seeded catalogue before browser checks.",
        },
      )
      .toBe(true);
  } finally {
    await client.dispose();
  }
}
