import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { REQUEST_ID_HEADER } from './request-id.middleware';

/**
 * One access-log line per request, stamped with the request id from
 * `RequestIdMiddleware`. See `docs/architecture.md` §6 and `docs/decisions.md`
 * D34.
 *
 * ## What it is for
 *
 * `RequestIdMiddleware` already puts a `x-request-id` on the request and echoes it
 * on the response, but on its own that only lets a *client* quote an id — nothing
 * server-side ever wrote the id down. This middleware closes the loop: the access
 * line carries the id, so the same id a passenger reads off an error envelope
 * (`ErrorEnvelope.requestId`) finds the exact `method path status duration` line
 * for their request. It is the minimum that makes a support question answerable
 * from logs.
 *
 * ## Why `finish`
 *
 * The status code and the true duration are only known once the response has been
 * flushed, so the line is written on the `finish` event rather than before
 * `next()`. A handler that throws still reaches it: the exception filter writes
 * the response first, then `finish` fires, so a failed request is logged exactly
 * like a successful one.
 *
 * ## What it deliberately does not log
 *
 * No body and no headers beyond the id. A request body can carry a password
 * (`POST /auth/login`) and a header can carry a bearer token, so logging either
 * would turn the access log into a credential store.
 */
@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(request: Request, response: Response, next: NextFunction): void {
    const startedAt = process.hrtime.bigint();

    response.on('finish', () => {
      const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const header = request.headers[REQUEST_ID_HEADER];
      const requestId =
        typeof header === 'string' && header.length > 0 ? header : '-';

      this.logger.log(
        `${request.method} ${request.originalUrl} ${response.statusCode} ${elapsedMs.toFixed(1)}ms rid=${requestId}`,
      );
    });

    next();
  }
}
