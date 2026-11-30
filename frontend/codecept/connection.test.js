import assert from "node:assert/strict";

Feature("Runtime connection");

Scenario("shows the health and runtime settings from the isolated API", async ({ I }) => {
  const health = await I.sendGetRequest("/health");
  assert.equal(health.status, 200);
  assert.deepEqual(health.data, { status: "ok", simulator_enabled: false });

  const settings = await I.sendGetRequest("/settings");
  assert.equal(settings.status, 200);
  assert.equal(settings.data.data_source, "synthetic");

  I.amOnPage("/settings");
  I.waitForText("synthetic demo telemetry");
  I.see("Settings & connection", "h1");
  I.seeTextEquals("ok", { xpath: '//dt[.="Connection"]/following-sibling::dd[1]' });
  I.seeTextEquals("Disabled", { xpath: '//dt[.="Simulator"]/following-sibling::dd[1]' });
});
