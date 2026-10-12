import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Puts a correlation id on every request and echoes it on the response.
 *
 * The id is the thread that ties a user's report to the server's own record:
 * `RequestLoggingMiddleware` writes it on the access line and
 * `AllExceptionsFilter` puts it in the error envelope. See `docs/architecture.md`
 * §6 and `docs/decisions.md` D34.
 *
 * ## Why the incoming header is validated
 *
 * A client-supplied id is kept only when it is short and made of characters that
 * cannot forge a log line. The header is attacker-controlled: it is reflected on
 * the response and written into the access log (and the error envelope's
 * `requestId`). Without a shape check, a value containing a newline could inject a
 * second, fabricated access line into the log, and an unbounded value could bloat
 * every line. A supplied id that fails the check is discarded and a fresh UUID is
 * used instead, so a bad header is a non-event rather than a rejected request —
 * the request's identity is ours to assign either way.
 */
const SAFE_REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.headers[REQUEST_ID_HEADER];
    const requestId =
      typeof incoming === 'string' && SAFE_REQUEST_ID.test(incoming)
        ? incoming
        : randomUUID();

    req.headers[REQUEST_ID_HEADER] = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);
    next();
  }
}
