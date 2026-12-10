import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * Global exception filter that normalizes validation errors, HTTP exceptions,
 * and unexpected runtime errors into a consistent JSON payload.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'An unexpected server error occurred.';
    let errorName = 'Internal Server Error';
    const extra: Record<string, unknown> = {};

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const obj = res as Record<string, unknown>;
        if (Array.isArray(obj.message)) {
          message = obj.message.join('; ');
          extra.validationErrors = obj.message;
        } else if (typeof obj.message === 'string') {
          message = obj.message;
        }
        if (typeof obj.error === 'string') {
          errorName = obj.error;
        }
        for (const key of ['rowErrors', 'missing', 'required', 'details']) {
          if (obj[key] !== undefined) {
            extra[key] = obj[key];
          }
        }
      }
      if (errorName === 'Internal Server Error' && status < 500) {
        errorName = HttpStatus[status] || 'Request Error';
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
      if (exception.name === 'CastError') {
        status = HttpStatus.BAD_REQUEST;
        errorName = 'Bad Request';
        message = 'Invalid resource identifier format.';
      }
    } else {
      this.logger.error(`Unknown exception: ${String(exception)}`);
    }

    response.status(status).json({
      statusCode: status,
      error: errorName,
      message,
      ...extra,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
