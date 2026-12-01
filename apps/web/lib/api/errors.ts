/** An error the API answers with as `{ error: { code, message } }`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

/** Postgres / domain function error codes → HTTP. */
export function fromDbError(error: { code?: string; message: string }): ApiError {
  switch (error.code) {
    case "28000":
      return new ApiError(401, "unauthenticated");
    case "42501":
      return new ApiError(403, "forbidden", error.message);
    case "P0002":
      return new ApiError(404, "not_found", error.message);
    case "22023":
    case "22P02":
    case "23514":
    case "22007":
    case "22008":
      return new ApiError(400, "invalid_input", error.message);
    case "P0001":
      return new ApiError(409, "conflict", error.message);
    default:
      return new ApiError(500, "internal", "Something went wrong");
  }
}
