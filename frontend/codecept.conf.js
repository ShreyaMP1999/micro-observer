export const config = {
  name: "micro-observer",
  tests: "./codecept/*.test.js",
  output: "./codecept-results",
  noGlobals: true,
  helpers: {
    Playwright: {
      url: process.env.CODECEPT_UI_URL,
      browser: "chromium",
      show: process.env.CODECEPT_SHOW === "1",
      waitForTimeout: 5000,
      trace: true,
    },
    REST: {
      endpoint: process.env.CODECEPT_API_URL,
      timeout: 5000,
    },
  },
  plugins: {
    screenshot: { enabled: true },
  },
};
