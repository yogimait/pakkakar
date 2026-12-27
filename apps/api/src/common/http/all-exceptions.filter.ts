import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { AppException } from '../errors/app.exception';
import { ErrorCode } from '../errors/error-codes';
import { fail } from './envelope';

interface ValidationErrorBody {
  message: string[];
  error: string;
  statusCode: number;
}

function isValidationErrorBody(value: unknown): value is ValidationErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as ValidationErrorBody).message)
  );
}

const HTTP_STATUS_CODES: Record<number, ErrorCode> = {
  400: 'VALIDATION_FAILED',
  401: 'VALIDATION_FAILED',
  403: 'VALIDATION_FAILED',
  404: 'NOT_FOUND',
  409: 'DUPLICATE_RESOURCE',
  413: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') return;
    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) return;

    const request = host.switchToHttp().getRequest<Request>();

    let statusCode: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = 'INTERNAL_ERROR';
    let message = 'Something went wrong. Please try again.';
    let details: Record<string, unknown> | undefined;

    if (exception instanceof AppException) {
      statusCode = exception.statusCode;
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      message = exception.message;
      const body = exception.getResponse();
      if (isValidationErrorBody(body)) {
        code = 'VALIDATION_FAILED';
        message = 'Request validation failed.';
        details = { errors: body.message };
      } else {
        code = HTTP_STATUS_CODES[statusCode] ?? 'INTERNAL_ERROR';
        if (typeof body === 'string') message = body;
      }
    } else if (
      (exception as { type?: string; status?: number } | null)?.type === 'entity.too.large' ||
      (exception as { status?: number } | null)?.status === 413
    ) {
      statusCode = HttpStatus.PAYLOAD_TOO_LARGE;
      code = 'PAYLOAD_TOO_LARGE';
      message = 'Request body is too large (25 MB limit).';
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') {
        statusCode = HttpStatus.NOT_FOUND;
        code = 'NOT_FOUND';
        message = 'The requested resource does not exist.';
      } else if (exception.code === 'P2002') {
        statusCode = HttpStatus.CONFLICT;
        code = 'DUPLICATE_RESOURCE';
        message = 'A resource with those values already exists.';
      }
    }

    const logLine = `${request.method} ${request.originalUrl.split('?')[0]} -> ${statusCode} ${code}`;
    if (statusCode >= 500) {
      this.logger.error(
        `${logLine}: ${exception instanceof Error ? (exception.stack ?? exception.message) : String(exception)}`,
      );
    } else {
      this.logger.warn(logLine);
    }

    response.status(statusCode).json(fail(statusCode, message, code, details));
  }
}
