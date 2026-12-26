import {
  defaultMessageForError,
  ErrorCode,
  statusForError,
} from './error-codes';

export class AppException extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, message?: string, details?: Record<string, unknown>) {
    super(message ?? defaultMessageForError(code));
    this.name = 'AppException';
    this.code = code;
    this.statusCode = statusForError(code);
    this.details = details;
  }
}
