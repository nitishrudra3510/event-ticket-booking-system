export type AdminBootstrapOperation =
  | "validate bootstrap credentials"
  | "initialize PrismaPg client"
  | "look up administrator"
  | "insert administrator"
  | "disconnect PrismaPg client";

export type AdminPromotionOperation =
  | "validate promotion request"
  | "initialize PrismaPg client"
  | "look up promotion target"
  | "conditionally promote administrator"
  | "disconnect PrismaPg client";

export type PrismaDiagnosticOperation =
  | "validate diagnostic inputs"
  | "initialize PrismaPg client"
  | "inspect session identity"
  | "read-only administrator lookup"
  | "disconnect PrismaPg client";

type PrismaFailureOperation =
  | AdminBootstrapOperation
  | AdminPromotionOperation
  | PrismaDiagnosticOperation;

type PrismaFailureContext =
  | "Admin bootstrap"
  | "Admin promotion"
  | "PrismaPg diagnostic";

const safeMetadataFields = new Set([
  "modelName",
  "database_name",
  "schema",
  "table",
  "column",
  "constraint",
  "field_name"
]);

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

function safeCode(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Z0-9_]{3,32}$/.test(value)
    ? value
    : undefined;
}

function safeName(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z][A-Za-z0-9_.]{0,63}$/.test(value)
    ? value
    : undefined;
}

function safeCauseReason(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 200) {
    return undefined;
  }

  const allowedPatterns = [
    /^permission denied for (?:database|schema|table|sequence|type|relation|column) "?[A-Za-z0-9_.$-]+"?$/i,
    /^new row violates row-level security policy for table "[A-Za-z0-9_.$-]+"$/i,
    /^duplicate key value violates unique constraint "[A-Za-z0-9_.$-]+"$/i,
    /^relation "[A-Za-z0-9_.$-]+" does not exist$/i,
    /^column "[A-Za-z0-9_.$-]+" does not exist$/i
  ];

  return allowedPatterns.some((pattern) => pattern.test(value))
    ? value
    : undefined;
}

function getSafeMetadata(
  metadata: unknown
): Record<string, string> | undefined {
  const record = asRecord(metadata);
  if (!record) {
    return undefined;
  }

  const safeEntries: [string, string][] = [];
  for (const [key, value] of Object.entries(record)) {
    if (
      safeMetadataFields.has(key) &&
      typeof value === "string" &&
      /^[A-Za-z0-9_.$-]{1,128}$/.test(value)
    ) {
      safeEntries.push([key, value]);
    }
  }

  return safeEntries.length > 0 ? Object.fromEntries(safeEntries) : undefined;
}

function getSafeCause(
  error: unknown
): { name?: string; code?: string; reason?: string } | undefined {
  const errorRecord = asRecord(error);
  const metadata = asRecord(errorRecord?.meta);
  let current = errorRecord?.cause ?? metadata?.driverAdapterError;
  let name: string | undefined;
  let code: string | undefined;
  let reason = safeCauseReason(metadata?.database_error);

  for (let depth = 0; depth < 3; depth += 1) {
    const record = asRecord(current);
    if (!record) {
      break;
    }

    name ??= safeName(record.name);
    code ??= safeCode(record.code) ?? safeCode(record.originalCode);
    reason ??=
      safeCauseReason(record.message) ??
      safeCauseReason(record.originalMessage);

    current = record.cause;
  }

  return name || code || reason
    ? {
        ...(name ? { name } : {}),
        ...(code ? { code } : {}),
        ...(reason ? { reason } : {})
      }
    : undefined;
}

export function formatPrismaFailure(
  context: PrismaFailureContext,
  operation: PrismaFailureOperation,
  error: unknown
): string {
  const record = asRecord(error);
  const errorName = safeName(record?.name);
  const code = safeCode(record?.code);
  const metadata = getSafeMetadata(record?.meta);
  const cause = getSafeCause(error);

  return `${context} failed: ${JSON.stringify({
    operation,
    ...(errorName ? { errorName } : {}),
    ...(code ? { code } : {}),
    ...(metadata ? { metadata } : {}),
    ...(cause ? { cause } : {})
  })}. Raw error text and credentials were omitted.`;
}

export function formatAdminBootstrapFailure(
  operation: AdminBootstrapOperation,
  error: unknown
): string {
  return formatPrismaFailure("Admin bootstrap", operation, error);
}
