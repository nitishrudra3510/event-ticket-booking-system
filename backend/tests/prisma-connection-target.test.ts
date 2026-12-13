import { getTargetDetails } from "../src/db/prisma-connection-target";

describe("Prisma PostgreSQL connection target inspection", () => {
  it("uses PostgreSQL URL parsing without exposing credential values", () => {
    const target = getTargetDetails(
      "postgresql://admin%40example.test:private-password@url-host.test:5432/event_ticket_booking_3l03?host=pool-host.test&port=6432&sslmode=verify-full",
      {}
    );

    expect(target).toMatchObject({
      host: "pool-host.test",
      database: "event_ticket_booking_3l03",
      port: "6432",
      sslMode: "verify-full",
      connectionUserSource: "URL authority"
    });
    expect(target.matchesEffectiveRole("admin@example.test")).toBe(true);
    expect(JSON.stringify(target)).not.toContain("private-password");
  });

  it("accounts for pg URL-query and environment fallbacks without exposing them", () => {
    const target = getTargetDetails(
      "postgresql://url-user:private-password@url-host.test/database-from-path?user=query-user&password=query-password&host=query-host.test&ssl=1&options=-c%20role%3Dother",
      {
        PGUSER: "environment-user",
        PGPASSWORD: "environment-password",
        PGHOST: "environment-host",
        PGDATABASE: "environment-database",
        PGPORT: "6432",
        PGSSLMODE: "verify-ca",
        PGOPTIONS: "-c role=environment-role"
      }
    );

    expect(target).toMatchObject({
      host: "query-host.test",
      database: "database-from-path",
      port: "6432",
      sslMode: "URL ssl=1",
      connectionUserSource: "URL query parameter",
      connectionOptionsProvided: true,
      passwordQueryParameterProvided: true,
      pgPasswordFallbackPresent: true
    });

    const serialized = JSON.stringify(target);
    expect(serialized).not.toContain("private-password");
    expect(serialized).not.toContain("query-password");
    expect(serialized).not.toContain("environment-password");
    expect(serialized).not.toContain("environment-user");
    expect(serialized).not.toContain("environment-role");
  });

  it("reports when the connection role and database come from pg environment defaults", () => {
    const target = getTargetDetails("postgresql://db-host.test/", {
      PGUSER: "private-role",
      PGPASSWORD: "private-password",
      PGDATABASE: "event_ticket_booking_3l03",
      PGPORT: "6432",
      PGSSLMODE: "require"
    });

    expect(target).toMatchObject({
      database: "event_ticket_booking_3l03",
      port: "6432",
      sslMode: "require",
      connectionUserSource: "PGUSER environment fallback"
    });
    expect(target.matchesEffectiveRole("private-role")).toBe(true);
    expect(JSON.stringify(target)).not.toContain("private-role");
    expect(JSON.stringify(target)).not.toContain("private-password");
  });
});
