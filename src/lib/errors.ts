export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown) {
  return new AppError(400, "BAD_REQUEST", message, details);
}

export function unauthorized(message = "You must be signed in to continue.") {
  return new AppError(401, "UNAUTHORIZED", message);
}

export function forbidden(message = "You do not have permission to perform this action.") {
  return new AppError(403, "FORBIDDEN", message);
}

export function notFound(message = "The requested resource was not found.") {
  return new AppError(404, "NOT_FOUND", message);
}

export function conflict(message: string, details?: unknown) {
  return new AppError(409, "CONFLICT", message, details);
}

export function unprocessable(message: string, details?: unknown) {
  return new AppError(422, "UNPROCESSABLE_ENTITY", message, details);
}

export function tooManyRequests(message: string, retryAfterSeconds?: number) {
  const error = new AppError(429, "RATE_LIMITED", message);
  if (retryAfterSeconds) error.details = { retryAfterSeconds };
  return error;
}

export function serviceUnavailable(message: string) {
  return new AppError(503, "SERVICE_UNAVAILABLE", message);
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
