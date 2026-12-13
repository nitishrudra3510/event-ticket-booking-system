export interface PrismaConnectionTarget {
  host: string;
  hostSource: string;
  database: string;
  databaseSource: string;
  port: string;
  portSource: string;
  schemaOption: string | null;
  sslMode: string;
  sslSource: string;
  sslParameterProvided: boolean;
  sslRootCertificateProvided: boolean;
  sslClientCertificateProvided: boolean;
  sslClientKeyProvided: boolean;
  connectionOptionsProvided: boolean;
  pgOptionsEnvironmentPresent: boolean;
  connectionUserSource: string;
  matchesEffectiveRole: (role: string) => boolean | undefined;
  urlUsernameProvided: boolean;
  userQueryParameterProvided: boolean;
  urlPasswordProvided: boolean;
  passwordQueryParameterProvided: boolean;
  pgUserFallbackPresent: boolean;
  pgPasswordFallbackPresent: boolean;
}

export function getTargetDetails(
  connectionString: string,
  environment: NodeJS.ProcessEnv = process.env
): PrismaConnectionTarget {
  const url = new URL(connectionString);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("A PostgreSQL connection URL is required");
  }

  const queryUser = url.searchParams.get("user");
  const authorityUser = decodeURIComponent(url.username);
  const connectionUser =
    queryUser ||
    authorityUser ||
    environment.PGUSER ||
    (process.platform === "win32" ? environment.USERNAME : environment.USER);
  const pathDatabase = decodeURI(url.pathname.replace(/^\/+/, ""));
  const queryHost = url.searchParams.get("host");
  const authorityHost = decodeURIComponent(url.hostname);
  const queryPort = url.searchParams.get("port");
  const sslModeParameter = url.searchParams.get("sslmode");
  const hasUrlSslParameters = [
    "ssl",
    "sslmode",
    "sslcert",
    "sslkey",
    "sslrootcert"
  ].some((parameter) => url.searchParams.has(parameter));

  if (!queryHost && !authorityHost && !environment.PGHOST) {
    throw new Error("A PostgreSQL host is required");
  }

  return {
    host:
      queryHost ||
      authorityHost ||
      environment.PGHOST ||
      "localhost",
    hostSource: queryHost
      ? "URL query parameter"
      : authorityHost
        ? "URL authority"
        : "PGHOST environment fallback",
    database:
      pathDatabase ||
      environment.PGDATABASE ||
      connectionUser ||
      "(driver default)",
    databaseSource: pathDatabase
      ? "URL path"
      : environment.PGDATABASE
        ? "PGDATABASE environment fallback"
        : connectionUser
          ? "defaults to effective user"
          : "driver default",
    port:
      queryPort ||
      url.port ||
      environment.PGPORT ||
      "5432",
    portSource: queryPort
      ? "URL query parameter"
      : url.port
        ? "URL authority"
        : environment.PGPORT
          ? "PGPORT environment fallback"
          : "pg default",
    schemaOption: url.searchParams.get("schema"),
    sslMode:
      sslModeParameter ||
      (url.searchParams.has("ssl")
        ? `URL ssl=${url.searchParams.get("ssl")}`
        : hasUrlSslParameters
          ? "(configured by URL SSL parameters)"
          : environment.PGSSLMODE || "(pg default)"),
    sslSource: hasUrlSslParameters
      ? "URL parameters"
      : environment.PGSSLMODE
        ? "PGSSLMODE environment fallback"
        : "pg default",
    sslParameterProvided: url.searchParams.has("ssl"),
    sslRootCertificateProvided: url.searchParams.has("sslrootcert"),
    sslClientCertificateProvided: url.searchParams.has("sslcert"),
    sslClientKeyProvided: url.searchParams.has("sslkey"),
    connectionOptionsProvided: url.searchParams.has("options"),
    pgOptionsEnvironmentPresent: Boolean(environment.PGOPTIONS),
    connectionUserSource: queryUser
      ? "URL query parameter"
      : authorityUser
        ? "URL authority"
        : environment.PGUSER
          ? "PGUSER environment fallback"
          : connectionUser
            ? "OS user default"
            : "driver default",
    matchesEffectiveRole: (role) =>
      connectionUser ? role === connectionUser : undefined,
    urlUsernameProvided: Boolean(url.username),
    userQueryParameterProvided: url.searchParams.has("user"),
    urlPasswordProvided: Boolean(url.password),
    passwordQueryParameterProvided: url.searchParams.has("password"),
    pgUserFallbackPresent: Boolean(environment.PGUSER),
    pgPasswordFallbackPresent: Boolean(environment.PGPASSWORD)
  };
}
