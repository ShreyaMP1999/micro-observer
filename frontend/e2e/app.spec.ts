import { test, expect } from "@playwright/test";

test("dashboard search, service navigation and live refresh", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "System Overview" })).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(5);
  await page.getByLabel("Search services").fill("payments");
  await expect(page.getByRole("row")).toHaveCount(2);
  await page.getByRole("link", { name: "Payments Service", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Payments Service" })).toBeVisible();
  await expect(page.getByText("Current Metrics")).toBeVisible();
  const heartbeat = page.locator(".service-header__heartbeat");
  const initial = await heartbeat.textContent();
  await expect(heartbeat).not.toHaveText(initial!, { timeout: 10000 });
  expect(errors).toEqual([]);
});

test("acknowledgement closes an alert and persists on reload", async ({ page, request }) => {
  await expect.poll(async () => {
    const response = await request.get("http://127.0.0.1:8000/alerts/?only_open=true");
    return (await response.json()).length;
  }).toBeGreaterThan(0);
  await page.goto("/alerts");
  const incident = page.locator(".alert-list__item").filter({ has: page.getByRole("button", { name: "Acknowledge", exact: true }) }).first();
  await expect(incident).toBeVisible();
  const responsePromise = page.waitForResponse(response => response.url().endsWith("/acknowledge") && response.request().method() === "POST");
  await incident.getByRole("button", { name: "Acknowledge", exact: true }).click();
  const response = await responsePromise;
  expect(response.ok()).toBe(true);
  const acknowledged = await response.json();
  expect(acknowledged.acknowledged).toBe(true);
  await page.reload();
  const all = await (await request.get("http://127.0.0.1:8000/alerts/?limit=500")).json();
  expect(all.find((alert: {id: string}) => alert.id === acknowledged.id)?.acknowledged).toBe(true);
});

test("connection settings, mobile layout and missing routes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings & connection" })).toBeVisible();
  await expect(page.getByText("synthetic demo telemetry", { exact: true })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await page.goto("/does-not-exist");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("dashboard survives a failed refresh and recovers", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Auth Service", exact: true })).toBeVisible();
  await page.route("**/services/summary", route => route.fulfill({ status: 503, body: "Unavailable" }));
  await expect(page.getByRole("alert")).toContainText("Showing last received data", { timeout: 10000 });
  await expect(page.getByRole("link", { name: "Auth Service", exact: true })).toBeVisible();
  await page.unroute("**/services/summary");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});
