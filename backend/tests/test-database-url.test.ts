import { getTestDatabaseUrl } from "../src/db/test-database-url";

describe("test database URL safety", () => {
  it("requires an explicit test database URL", () => {
    expect(() => getTestDatabaseUrl({})).toThrow(
      "TEST_DATABASE_URL must be configured"
    );
  });

  it("rejects Render database hosts", () => {
    expect(() =>
      getTestDatabaseUrl({
        TEST_DATABASE_URL:
          "postgresql://test-user:test-password@dpg-example.oregon-postgres.render.com./event_ticket_booking_test"
      })
    ).toThrow("cannot target a Render-managed database host");
  });

  it("rejects the configured application database target", () => {
    expect(() =>
      getTestDatabaseUrl({
        DATABASE_URL:
          "postgresql://app-user:app-password@localhost/event_ticket_booking_test",
        TEST_DATABASE_URL:
          "postgresql://test-user:test-password@127.0.0.1/event_ticket_booking_test"
      })
    ).toThrow("must not target the configured application database");
  });

  it("accounts for the application's effective host query parameter", () => {
    expect(() =>
      getTestDatabaseUrl({
        DATABASE_URL:
          "postgresql://app-user:app-password@db-proxy.example.test/event_ticket_booking_test?host=localhost",
        TEST_DATABASE_URL:
          "postgresql://test-user:test-password@127.0.0.1/event_ticket_booking_test"
      })
    ).toThrow("must not target the configured application database");
  });

  it("checks every host in an application's host list", () => {
    expect(() =>
      getTestDatabaseUrl({
        DATABASE_URL:
          "postgresql://app-user:app-password@db-proxy.example.test/event_ticket_booking_test?host=localhost,remote.example.test",
        TEST_DATABASE_URL:
          "postgresql://test-user:test-password@127.0.0.1/event_ticket_booking_test"
      })
    ).toThrow("must not target the configured application database");
  });

  it("rejects non-local test hosts", () => {
    expect(() =>
      getTestDatabaseUrl({
        DATABASE_URL:
          "postgresql://app-user:app-password@db.example.test/event_ticket_booking",
        TEST_DATABASE_URL:
          "postgresql://test-user:test-password@separate-db.example.test/event_ticket_booking_test"
      })
    ).toThrow("must target localhost, 127.0.0.1, or ::1");
  });

  it.each([
    ["localhost", "localhost"],
    ["IPv4 loopback", "127.0.0.1"],
    ["IPv6 loopback", "[::1]"]
  ])("allows a dedicated test database on %s", (_label, host) => {
    const testDatabaseUrl = `postgresql://test-user:test-password@${host}:5432/event_ticket_booking_test`;

    expect(
      getTestDatabaseUrl({
        DATABASE_URL:
          `postgresql://app-user:app-password@${host}:5432/event_ticket_booking`,
        TEST_DATABASE_URL: testDatabaseUrl
      })
    ).toBe(testDatabaseUrl);
  });

  it("requires a test marker in the database name", () => {
    expect(() =>
      getTestDatabaseUrl({
        TEST_DATABASE_URL:
          "postgresql://test-user:test-password@localhost:5432/event_ticket_booking"
      })
    ).toThrow("dedicated database name containing 'test'");
  });

  it("rejects URL parameters that could override the checked host", () => {
    expect(() =>
      getTestDatabaseUrl({
        TEST_DATABASE_URL:
          "postgresql://test-user:test-password@localhost:5432/event_ticket_booking_test?host=production.example.test"
      })
    ).toThrow("must identify a PostgreSQL host and database");
  });

  it("does not include the connection URL in validation errors", () => {
    const secretUrl =
      "postgresql://private-user:private-password@dpg-example.render.com/event_ticket_booking_test";

    let validationError: unknown;
    try {
      getTestDatabaseUrl({ TEST_DATABASE_URL: secretUrl });
    } catch (error) {
      validationError = error;
    }

    expect(validationError).toBeInstanceOf(Error);
    if (!(validationError instanceof Error)) return;
    expect(validationError.message).not.toContain("private-user");
    expect(validationError.message).not.toContain("private-password");
    expect(validationError.message).not.toContain("dpg-example");
  });
});
