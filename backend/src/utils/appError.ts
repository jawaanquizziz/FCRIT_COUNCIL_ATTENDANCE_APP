export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = 'INTERNAL_ERROR',
    details?: unknown
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

export const Errors = {
  badRequest: (message: string, code = 'BAD_REQUEST', details?: unknown) =>
    new AppError(message, 400, code, details),
  unauthorized: (message = 'Authentication required', code = 'UNAUTHORIZED') =>
    new AppError(message, 401, code),
  forbidden: (message = 'Insufficient permissions', code = 'FORBIDDEN') =>
    new AppError(message, 403, code),
  notFound: (message = 'Resource not found', code = 'NOT_FOUND', details?: unknown) =>
    new AppError(message, 404, code, details),
  conflict: (message: string, code = 'CONFLICT', details?: unknown) =>
    new AppError(message, 409, code, details),
  tooManyRequests: (message = 'Too many requests', code = 'RATE_LIMITED') =>
    new AppError(message, 429, code),
};
