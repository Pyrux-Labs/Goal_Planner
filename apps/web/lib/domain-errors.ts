import { DomainError } from "@gp/db";
import type { ErrorKey } from "@/lib/auth-errors";

/** What to say when the database refuses a write. */
export function errorKey(code: string | undefined): ErrorKey {
  switch (code) {
    case DomainError.notFound:
      return "not_found";
    case DomainError.superseded:
      return "superseded";
    case DomainError.invalidInput:
    case DomainError.checkViolation:
      return "invalid";
    default:
      return "unknown";
  }
}
