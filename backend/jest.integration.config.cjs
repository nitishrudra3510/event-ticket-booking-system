const baseConfig = require("./jest.config.cjs");

module.exports = {
  ...baseConfig,
  testMatch: ["<rootDir>/tests/bookings.postgres.test.ts"],
  testPathIgnorePatterns: ["/node_modules/"]
};
