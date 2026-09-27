import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { ZodError } from 'zod';

/** Invalid request payloads parsed with Zod → 400 with a readable message (not 500). */
@Catch(ZodError)
export class ZodExceptionFilter implements ExceptionFilter {
  catch(exception: ZodError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const issues = exception.issues.map((i) => ({
      path: i.path.join('.'),
      message: i.message,
    }));
    const first = exception.issues[0];
    // Custom refinements already read as sentences; built-in ones ("Required") need the field name.
    const message = !first
      ? 'Invalid request'
      : first.code === 'custom' || first.path.length === 0
        ? first.message
        : `${first.path.join('.')}: ${first.message}`;
    res.status(HttpStatus.BAD_REQUEST).json({
      statusCode: HttpStatus.BAD_REQUEST,
      error: 'Bad Request',
      message,
      issues,
    });
  }
}
