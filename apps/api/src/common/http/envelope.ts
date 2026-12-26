import type { ErrorCode } from '../errors/error-codes';
import type { ApiErrorResponse, ApiSuccessResponse } from './response.types';

export function ok<T>(data: T, statusCode = 200): ApiSuccessResponse<T> {
  return { status: true, statusCode, data };
}

export function fail(
  statusCode: number,
  message: string,
  code: ErrorCode,
  details?: Record<string, unknown>,
): ApiErrorResponse {
  return {
    status: false,
    statusCode,
    message,
    error: { code, ...(details ? { details } : {}) },
  };
}
