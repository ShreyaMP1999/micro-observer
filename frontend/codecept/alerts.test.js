import assert from "node:assert/strict";
import { locate } from "codeceptjs";

const authAlertId = "auth-cpu-open";
const authMessage = "Auth CPU threshold exceeded";
const paymentsMessage = "Payments error threshold exceeded";
const authAlert = locate(".alert-list__item").withText(authMessage);
const alertItems = ".alert-list__item";
const pagination = 'nav[aria-label="Alert pages"]';

Feature("Incident management");

Scenario("paginates through alert history and resets the page when filtered", ({ I }) => {
  I.amOnPage("/alerts");
  I.waitForText(paymentsMessage);
  I.dontSee("Recovered CPU incident 01", alertItems);
  I.seeElement(`${pagination} button:last-child:disabled`);

  I.click("All");
  I.waitForText("Recovered CPU incident 01", 5, alertItems);
  I.seeNumberOfVisibleElements(alertItems, 25);
  I.see("Page 1", pagination);

  I.click("Next", pagination);
  I.waitForText("Recovered CPU incident 25", 5, alertItems);
  I.see("Recovered CPU incident 24", alertItems);
  I.dontSee("Recovered CPU incident 01", alertItems);
  I.seeNumberOfVisibleElements(alertItems, 2);
  I.see("Page 2", pagination);
  I.seeElement(`${pagination} button:last-child:disabled`);

  I.click("Previous", pagination);
  I.waitForText("Recovered CPU incident 01", 5, alertItems);
  I.click("Next", pagination);
  I.waitForText("Recovered CPU incident 25", 5, alertItems);
  I.click("Open only");
  I.waitForText(paymentsMessage);
  I.see("Page 1", pagination);
  I.dontSee("Recovered CPU incident", alertItems);
  I.seeElement(`${pagination} button:first-child:disabled`);
});

Scenario("keeps an incident open on failure and persists a successful acknowledgement", async ({ I }) => {
  const acknowledgeUrl = `${process.env.CODECEPT_API_URL}/alerts/${authAlertId}/acknowledge`;
  I.amOnPage("/alerts");
  I.waitForText(authMessage, 5, authAlert);
  I.usePlaywrightTo("return a temporary failure for the first acknowledgement", async ({ page }) => {
    await page.route(acknowledgeUrl, route => route.fulfill({
      status: 503,
      headers: { "Access-Control-Allow-Origin": process.env.CODECEPT_UI_URL },
      json: { detail: "Temporary test outage" },
    }), { times: 1 });
  });

  I.click("Acknowledge", authAlert);
  I.waitForText("503", 5, '[role="alert"]');
  I.waitForEnabled(locate("button").withText("Acknowledge").inside(authAlert));
  I.see(authMessage, authAlert);

  I.click("Acknowledge", authAlert);
  I.waitForDetached(authAlert);
  I.see(paymentsMessage, alertItems);
  I.dontSeeElement('[role="alert"]');

  I.refreshPage();
  I.waitForText(paymentsMessage, 5, alertItems);
  I.dontSee(authMessage, alertItems);
  I.click("All");
  I.waitForText("acknowledged", 5, authAlert);
  I.dontSeeElement(locate("button").inside(authAlert));

  const response = await I.sendGetRequest("/alerts/?limit=1");
  assert.equal(response.status, 200);
  assert.equal(response.data[0].id, authAlertId);
  assert.equal(response.data[0].acknowledged, true);
  assert.ok(Number.isFinite(Date.parse(response.data[0].resolved_at)));
});
