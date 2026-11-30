import assert from "node:assert/strict";

Feature("Telemetry API contracts");

Scenario("returns bounded, newest-first samples and service-scoped log levels", async ({ I }) => {
  const history = await I.sendGetRequest("/metrics/auth-service?limit=2");
  assert.equal(history.status, 200);
  assert.deepEqual(history.data.map(sample => sample.cpu_usage), [78.5, 31]);
  assert.ok(history.data.every(sample => sample.service_id === "auth-service"));
  assert.ok(Date.parse(history.data[0].timestamp) > Date.parse(history.data[1].timestamp));

  const bounded = await I.sendGetRequest("/metrics/auth-service?limit=1");
  assert.equal(bounded.status, 200);
  assert.deepEqual(bounded.data, [history.data[0]]);

  const latest = await I.sendGetRequest("/metrics/auth-service/latest");
  assert.equal(latest.status, 200);
  assert.deepEqual(latest.data, history.data[0]);

  const logs = await I.sendGetRequest("/logs/auth-service?level=INFO&limit=1");
  assert.equal(logs.status, 200);
  assert.deepEqual(logs.data.map(log => [log.id, log.service_id, log.level]), [
    ["auth-info", "auth-service", "INFO"],
  ]);

  const otherLogs = await I.sendGetRequest("/logs/payments-service?level=INFO");
  assert.equal(otherLogs.status, 200);
  assert.deepEqual(otherLogs.data, []);

  const empty = await I.sendGetRequest("/metrics/payments-service/latest");
  assert.equal(empty.status, 200);
  assert.equal(empty.data, null);
});

Scenario("returns distinct errors for invalid filters and unknown services", async ({ I }) => {
  const invalidLimit = await I.sendGetRequest("/metrics/auth-service?limit=501");
  assert.equal(invalidLimit.status, 422);
  assert.deepEqual(invalidLimit.data.detail[0].loc, ["query", "limit"]);

  const invalidLevel = await I.sendGetRequest("/logs/auth-service?level=DEBUG");
  assert.equal(invalidLevel.status, 422);
  assert.deepEqual(invalidLevel.data.detail[0].loc, ["query", "level"]);

  const missing = await I.sendGetRequest("/metrics/nonexistent-service/latest");
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.data, { detail: "Service not found" });
});
