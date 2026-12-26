import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Response } from 'express';
import { Observable, map } from 'rxjs';
import { ok } from './envelope';
import { ApiResponse } from './response.types';

function isApiResponse(value: unknown): value is ApiResponse<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ApiResponse<unknown>).status === 'boolean' &&
    typeof (value as ApiResponse<unknown>).statusCode === 'number'
  );
}

/**
 * Single enforcement point for the response envelope. Controllers return plain payloads.
 * Binary/media handlers that write directly to the response are skipped.
 */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((data: unknown) => {
        const response = context.switchToHttp().getResponse<Response>();
        if (response.headersSent) return data;
        if (data === undefined) return undefined;
        if (isApiResponse(data)) return data;
        return ok(data, response.statusCode);
      }),
    );
  }
}
