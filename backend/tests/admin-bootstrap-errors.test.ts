import {
  formatAdminBootstrapFailure,
  formatPrismaFailure
} from "../src/auth/admin-bootstrap-errors";

describe("admin bootstrap failure diagnostics", () => {
  it("reports the operation and safe Prisma metadata without exposing secrets", () => {
    const error = Object.assign(
      new Error(
        "postgresql://db-user:db-password@host/db password=admin-password"
      ),
      {
        code: "P1010",
        meta: {
          modelName: "User",
          database_name: "event_ticket_booking_3l03",
          schema: "public",
          database_user: "private-db-user",
          database_url: "postgresql://private-url",
          password: "admin-password",
          query: "INSERT INTO User"
        },
        cause: Object.assign(new Error("password=admin-password"), {
          code: "42501"
        })
      }
    );

    const message = formatAdminBootstrapFailure(
      "insert administrator",
      error
    );

    expect(message).toContain("insert administrator");
    expect(message).toContain("P1010");
    expect(message).toContain("42501");
    expect(message).toContain("event_ticket_booking_3l03");
    expect(message).toContain("modelName");
    expect(message).not.toContain("db-password");
    expect(message).not.toContain("admin-password");
    expect(message).not.toContain("private-db-user");
    expect(message).not.toContain("postgresql://");
    expect(message).not.toContain("INSERT INTO");
  });

  it("does not print arbitrary error messages or unsupported metadata", () => {
    const error = Object.assign(
      new Error("JWT_SECRET=private-value"),
      {
        meta: {
          database_error: "password=private-value",
          connection_string: "postgresql://private-url"
        }
      }
    );

    const message = formatAdminBootstrapFailure(
      "look up administrator",
      error
    );

    expect(message).toContain("look up administrator");
    expect(message).toContain("Error");
    expect(message).not.toContain("private-value");
    expect(message).not.toContain("postgresql://");
    expect(message).not.toContain("database_error");
  });

  it("reports an allowlisted database cause such as row-level security denial", () => {
    const error = Object.assign(new Error("P1010"), {
      code: "P1010",
      cause: Object.assign(
        new Error(
          'new row violates row-level security policy for table "User"'
        ),
        { code: "42501" }
      )
    });

    const message = formatAdminBootstrapFailure(
      "insert administrator",
      error
    );

    expect(message).toContain("42501");
    expect(message).toContain(
      "new row violates row-level security policy for table"
    );
  });

  it("reports SQLSTATE 28000 for a read-only PrismaPg diagnostic safely", () => {
    const error = Object.assign(new Error("P1010"), {
      code: "P1010",
      meta: {
        modelName: "User",
        database_user: "private-role",
        connection_string: "postgresql://private-url",
        driverAdapterError: {
          name: "DriverAdapterError",
          code: "28000"
        }
      }
    });

    const message = formatPrismaFailure(
      "PrismaPg diagnostic",
      "inspect session identity",
      error
    );

    expect(message).toContain("PrismaPg diagnostic");
    expect(message).toContain("inspect session identity");
    expect(message).toContain("P1010");
    expect(message).toContain("28000");
    expect(message).toContain("modelName");
    expect(message).not.toContain("private-role");
    expect(message).not.toContain("postgresql://");
  });

  it("reports admin promotion failures without exposing sensitive data", () => {
    const error = Object.assign(
      new Error("DATABASE_URL=private-url passwordHash=private-hash"),
      {
        code: "P1010",
        meta: {
          modelName: "User",
          database_url: "postgresql://private-url",
          passwordHash: "private-hash"
        }
      }
    );

    const message = formatPrismaFailure(
      "Admin promotion",
      "conditionally promote administrator",
      error
    );

    expect(message).toContain("Admin promotion");
    expect(message).toContain("conditionally promote administrator");
    expect(message).toContain("P1010");
    expect(message).not.toContain("private-url");
    expect(message).not.toContain("private-hash");
    expect(message).not.toContain("DATABASE_URL=");
  });
});
