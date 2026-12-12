import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { CHK_TIERS_AVAILABLE } from '../constants/db-constraints.js';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      message =
        typeof body === 'string'
          ? body
          : ((body as { message?: string | string[] }).message ?? message);
    } else if (exception instanceof QueryFailedError) {
      const driver = (
        exception as { driverError?: { code?: string; constraint?: string } }
      ).driverError;
      if (driver?.code === '23505') {
        status = HttpStatus.CONFLICT;
        message = 'Resource already exists';
      } else if (
        driver?.code === '23514' &&
        driver.constraint === CHK_TIERS_AVAILABLE
      ) {
        status = HttpStatus.CONFLICT;
        message = 'Not enough stock';
      }
    } else if (
      typeof (exception as { status?: unknown })?.status === 'number'
    ) {
      const e = exception as { status: number; message?: string };
      status = e.status; // body-parser errors: 400, 413, ...
      message = e.message ?? message;
    }

    if (status >= 500) {
      this.logger.error(
        `${req.method} ${req.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    res.status(status).json({
      statusCode: status,
      message,
      path: req.url,
      timestamp: new Date().toISOString(),
    });
  }
}
