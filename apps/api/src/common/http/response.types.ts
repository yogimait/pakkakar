import type { ErrorCode } from '../errors/error-codes';

export interface ApiSuccessResponse<T> {
  status: true;
  statusCode: number;
  data: T;
}

export interface ApiErrorResponse {
  status: false;
  statusCode: number;
  message: string;
  error: {
    code: ErrorCode;
    details?: Record<string, unknown>;
  };
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;
