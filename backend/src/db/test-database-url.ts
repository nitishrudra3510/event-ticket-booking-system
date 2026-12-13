type DatabaseUrlEnvironment = {
  DATABASE_URL?: string;
  TEST_DATABASE_URL?: string;
};

type ParsedDatabaseTarget = {
  hostnames: string[];
  databaseName: string;
};

function parseDatabaseTarget(
  connectionString: string,
  variableName: string,
  allowHostParameter = false
): ParsedDatabaseTarget {
  let url: URL;
  let databaseName: string;

  try {
    url = new URL(connectionString);
    databaseName = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error(`${variableName} must be a valid PostgreSQL connection URL`);
  }

  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !(allowHostParameter ? url.searchParams.get("host") || url.hostname : url.hostname) ||
    !databaseName ||
    (!allowHostParameter && url.searchParams.has("host")) ||
    url.searchParams.has("hostaddr") ||
    url.searchParams.has("service")
  ) {
    throw new Error(`${variableName} must identify a PostgreSQL host and database`);
  }

  const effectiveHost = allowHostParameter
    ? url.searchParams.get("host") || url.hostname
    : url.hostname;
  return {
    hostnames: effectiveHost.split(",").map((hostname) =>
      hostname
        .toLowerCase()
        .replace(/^\[|\]$/g, "")
        .replace(/\.$/, "")
    ),
    databaseName
  };
}

function isLocalHost(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "::1"].includes(hostname);
}

export function getTestDatabaseUrl(
  environment: DatabaseUrlEnvironment = process.env
): string {
  const testDatabaseUrl = environment.TEST_DATABASE_URL;
  if (!testDatabaseUrl) {
    throw new Error(
      "TEST_DATABASE_URL must be configured to run PostgreSQL integration tests"
    );
  }

  const testTarget = parseDatabaseTarget(
    testDatabaseUrl,
    "TEST_DATABASE_URL"
  );
  const testHostname = testTarget.hostnames[0];
  if (!/(^|[_-])(?:test|testing)(?:$|[_-])/i.test(testTarget.databaseName)) {
    throw new Error(
      "TEST_DATABASE_URL must use a dedicated database name containing 'test'"
    );
  }

  if (
    testHostname === "render.com" ||
    testHostname.endsWith(".render.com")
  ) {
    throw new Error(
      "TEST_DATABASE_URL cannot target a Render-managed database host"
    );
  }

  if (!isLocalHost(testTarget.hostnames[0])) {
    throw new Error(
      "TEST_DATABASE_URL must target localhost, 127.0.0.1, or ::1"
    );
  }

  const applicationDatabaseUrl = environment.DATABASE_URL;
  if (applicationDatabaseUrl) {
    const applicationTarget = parseDatabaseTarget(
      applicationDatabaseUrl,
      "DATABASE_URL",
      true
    );
    const sameHost = testTarget.hostnames.some((testHost) =>
      applicationTarget.hostnames.some(
        (applicationHost) =>
          testHost === applicationHost ||
          (isLocalHost(testHost) && isLocalHost(applicationHost))
      )
    );
    const sameDatabase =
      testTarget.databaseName === applicationTarget.databaseName;

    if (sameHost && sameDatabase) {
      throw new Error(
        "TEST_DATABASE_URL must not target the configured application database"
      );
    }
  }

  return testDatabaseUrl;
}
