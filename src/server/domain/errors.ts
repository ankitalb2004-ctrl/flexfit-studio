import { TRPCError } from "@trpc/server";

export type DomainErrorCode =
  | "NOT_FOUND"
  | "BAD_REQUEST"
  | "FORBIDDEN"
  | "UNAUTHORIZED"
  | "CONFLICT"
  | "INTERNAL_SERVER_ERROR";

/**
 * Base class for all domain-specific errors.
 */
export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }

  /**
   * Converts a domain error into a TRPCError.
   */
  toTRPCError(): TRPCError {
    return new TRPCError({
      code: this.code,
      message: this.message,
    });
  }
}

export class NotFoundError extends DomainError {
  constructor(message = "Resource not found.") {
    super("NOT_FOUND", message);
    this.name = "NotFoundError";
  }
}

export class BadRequestError extends DomainError {
  constructor(message = "Invalid request.") {
    super("BAD_REQUEST", message);
    this.name = "BadRequestError";
  }
}

export class ForbiddenError extends DomainError {
  constructor(message = "Forbidden.") {
    super("FORBIDDEN", message);
    this.name = "ForbiddenError";
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = "Sign in required.") {
    super("UNAUTHORIZED", message);
    this.name = "UnauthorizedError";
  }
}

export class ConflictError extends DomainError {
  constructor(message = "Conflict with existing resource.") {
    super("CONFLICT", message);
    this.name = "ConflictError";
  }
}

/**
 * Helper to ensure any thrown error is converted to a TRPCError if needed.
 */
export function handleServiceError(error: unknown): never {
  if (error instanceof DomainError) {
    throw error.toTRPCError();
  }
  if (error instanceof TRPCError) {
    throw error;
  }
  if (error instanceof Error) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: error.message,
      cause: error,
    });
  }
  throw new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "An unexpected error occurred.",
  });
}
