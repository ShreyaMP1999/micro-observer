Feature("Service dashboard");

Scenario("combines an owner search with a service status filter", ({ I }) => {
  I.amOnPage("/dashboard");
  I.waitForText("System Overview", 5, "h1");
  I.seeNumberOfVisibleElements("tbody tr", 4);

  I.fillField("Search services", "platform team");
  I.seeNumberOfVisibleElements("tbody tr", 1);
  I.see("Auth Service", "tbody");
  I.dontSee("Payments Service", "tbody");

  I.selectOption("Status", "Down");
  I.waitForText("No services match these filters.");
  I.dontSeeElement("tbody");

  I.clearField("Search services");
  I.waitForText("Payments Service", 5, "tbody");
  I.seeNumberOfVisibleElements("tbody tr", 1);
  I.dontSee("Auth Service", "tbody");

  I.selectOption("Status", "All statuses");
  I.seeNumberOfVisibleElements("tbody tr", 4);
});

Scenario("shows service-specific telemetry and clears it for a service without samples", ({ I }) => {
  I.amOnPage("/dashboard");
  I.waitForText("Auth Service", 5, "tbody");
  I.click("Auth Service", "tbody");
  I.waitForText("Authentication latency elevated");
  I.seeInCurrentUrl("/services/auth-service");
  I.see("Auth Service", "h1");
  I.see("Current Metrics");
  I.see("78.5%", ".metrics-overview");
  I.dontSee("31.0%", ".metrics-overview");

  I.click("Dashboard", "nav");
  I.waitForText("Payments Service", 5, "tbody");
  I.click("Payments Service", "tbody");
  I.waitForText("Payments Service", 5, "h1");
  I.see("No metrics yet.");
  I.see("No logs yet.");
  I.dontSee("Authentication latency elevated");
});
