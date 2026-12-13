import {
  formatPrismaFailure,
  type PrismaDiagnosticOperation
} from "../auth/admin-bootstrap-errors";
import { createPrismaClient } from "../db/prisma";
import { getTargetDetails } from "../db/prisma-connection-target";

interface SessionIdentity {
  database_name: string;
  effective_role: string;
  session_role: string;
  current_schema: string | null;
  server_address: string | null;
  can_connect: boolean;
  public_schema_usage: boolean;
  user_select: boolean;
  user_insert: boolean;
}

async function main(): Promise<void> {
  let operation: PrismaDiagnosticOperation = "validate diagnostic inputs";
  let prisma: ReturnType<typeof createPrismaClient> | undefined;

  try {
    const connectionString = process.env.DATABASE_URL;
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    if (!connectionString || !email) {
      throw new Error("DATABASE_URL and ADMIN_EMAIL must be supplied");
    }

    const target = getTargetDetails(connectionString);
    console.log(
      "PrismaPg diagnostic target:",
      JSON.stringify({
        host: target.host,
        hostSource: target.hostSource,
        database: target.database,
        databaseSource: target.databaseSource,
        port: target.port,
        portSource: target.portSource,
        schemaOption: target.schemaOption ?? "(Prisma default)",
        sslMode: target.sslMode,
        sslSource: target.sslSource,
        sslParameterProvided: target.sslParameterProvided,
        sslRootCertificateProvided: target.sslRootCertificateProvided,
        sslClientCertificateProvided: target.sslClientCertificateProvided,
        sslClientKeyProvided: target.sslClientKeyProvided,
        connectionOptionsProvided: target.connectionOptionsProvided,
        pgOptionsEnvironmentPresent: target.pgOptionsEnvironmentPresent,
        connectionUserSource: target.connectionUserSource,
        urlUsernameProvided: target.urlUsernameProvided,
        userQueryParameterProvided: target.userQueryParameterProvided,
        urlPasswordProvided: target.urlPasswordProvided,
        passwordQueryParameterProvided: target.passwordQueryParameterProvided,
        pgUserFallbackPresent: target.pgUserFallbackPresent,
        pgPasswordFallbackPresent: target.pgPasswordFallbackPresent
      })
    );

    operation = "initialize PrismaPg client";
    prisma = createPrismaClient(connectionString);

    operation = "inspect session identity";
    const [session] = await prisma.$queryRaw<SessionIdentity[]>`
      SELECT
        current_database() AS database_name,
        current_user AS effective_role,
        session_user AS session_role,
        current_schema() AS current_schema,
        inet_server_addr()::text AS server_address,
        has_database_privilege(
          current_user,
          current_database(),
          'CONNECT'
        ) AS can_connect,
        has_schema_privilege(
          current_user,
          'public',
          'USAGE'
        ) AS public_schema_usage,
        has_table_privilege(
          current_user,
          'public."User"',
          'SELECT'
        ) AS user_select,
        has_table_privilege(
          current_user,
          'public."User"',
          'INSERT'
        ) AS user_insert
    `;

    if (!session) {
      throw new Error("Session identity query returned no result");
    }

    console.log(
      "PrismaPg session:",
      JSON.stringify({
        database: session.database_name,
        databaseMatchesUrl: session.database_name === target.database,
        configuredRoleMatchesCurrentUser: target.matchesEffectiveRole(
          session.effective_role
        ),
        schema: session.current_schema,
        serverAddress: session.server_address,
        currentUserMatchesSessionUser:
          session.effective_role === session.session_role,
        canConnect: session.can_connect,
        publicSchemaUsage: session.public_schema_usage,
        userSelect: session.user_select,
        userInsert: session.user_insert
      })
    );

    operation = "read-only administrator lookup";
    const existingAccount = await prisma.user.findUnique({
      where: { email },
      select: { id: true }
    });
    console.log(
      "Read-only User lookup:",
      JSON.stringify({ succeeded: true, accountFound: existingAccount !== null })
    );
  } catch (error: unknown) {
    console.error(
      formatPrismaFailure("PrismaPg diagnostic", operation, error)
    );
    process.exitCode = 1;
  }

  if (prisma) {
    operation = "disconnect PrismaPg client";
    try {
      await prisma.$disconnect();
    } catch (error: unknown) {
      console.error(
        formatPrismaFailure("PrismaPg diagnostic", operation, error)
      );
      process.exitCode = 1;
    }
  }
}

void main();
