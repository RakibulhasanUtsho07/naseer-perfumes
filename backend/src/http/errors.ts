export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const badRequest = (message: string, details?: unknown): ApiError =>
  new ApiError(400, "BAD_REQUEST", message, details);

export const notFound = (message = "The requested resource was not found."): ApiError =>
  new ApiError(404, "NOT_FOUND", message);
