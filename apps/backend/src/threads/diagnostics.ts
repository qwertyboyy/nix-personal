import {
  threadsOAuthFailures,
  type ThreadsOAuthFailureCode,
} from "@nix/shared";
import { WorkspaceError } from "../routes/core.ts";

export type MetaDiagnostic = {
  httpStatus?: number;
  metaCode?: number;
  metaSubcode?: number;
};

// Never carry provider messages, payloads, URLs, tokens or Error.cause into diagnostics.
export function safeMetaDiagnostic(
  value: Record<string, unknown>,
): MetaDiagnostic {
  const result: MetaDiagnostic = {};
  for (const key of ["httpStatus", "metaCode", "metaSubcode"] as const) {
    const number = value[key];
    if (
      typeof number === "number" &&
      Number.isSafeInteger(number) &&
      number >= 0 &&
      number <= 2147483647 &&
      (key !== "httpStatus" || (number >= 100 && number <= 599))
    )
      result[key] = number;
  }
  return result;
}

export class ThreadsOAuthError extends WorkspaceError {
  readonly diagnostic: MetaDiagnostic;
  constructor(
    public reason: ThreadsOAuthFailureCode,
    diagnostic: MetaDiagnostic = {},
  ) {
    super(400, threadsOAuthFailures[reason]);
    this.diagnostic = safeMetaDiagnostic(diagnostic);
  }
}

export async function oauthStep<T>(
  reason: ThreadsOAuthFailureCode,
  run: () => Promise<T>,
): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ThreadsOAuthError) throw error;
    const diagnostic =
      error instanceof Error &&
      "diagnostic" in error &&
      typeof error.diagnostic === "object" &&
      error.diagnostic !== null
        ? safeMetaDiagnostic(error.diagnostic as Record<string, unknown>)
        : {};
    throw new ThreadsOAuthError(reason, diagnostic);
  }
}
