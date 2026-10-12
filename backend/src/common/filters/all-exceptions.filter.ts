import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { REQUEST_ID_HEADER } from '../middleware/request-id.middleware';

/**
 * The one shape every error leaves the API in, whatever raised it.
 *
 * ## Why a filter rather than the framework default
 *
 * Nest's built-in handler answers an `HttpException` with `{ statusCode, message,
 * error }`, a `ValidationPipe` failure with `message` as a *string array*, and an
 * unhandled fault with a bare 500 whose body differs again — three shapes for one
 * concept. A client that wants to show the message and quote a request id has to
 * sniff which shape arrived; a client that forgets reads `undefined` on exactly
 * the path (the unexpected 500) where the id matters most. One filter removes the
 * branch. See `docs/architecture.md` §6 and `docs/decisions.md` D33.
 *
 * ## What is deliberately preserved
 *
 * `message` keeps its `string | string[]` type. Business refusals (E1, E5, …) are
 * single strings a screen shows verbatim, and the field-validation array is what
 * `frontend/lib/apiClient.ts` already joins. Changing it to a new name would have
 * forced a frontend change for no product gain, so the envelope *adds* `code`,
 * `requestId`, `path` and `timestamp` around the message rather than replacing it.
 *
 * ## Why a 5xx says nothing
 *
 * An internal fault's own words can name a table, a column or a query. The caller
 * gets a fixed sentence plus the request id to quote; the real message and stack
 * go to the log, where the id joins them to the access line the request-logging
 * middleware wrote for the same request.
 */
export type ErrorEnvelope = {
  /** The HTTP status, repeated in the body so it survives a proxy that strips it. */
  statusCode: number;
  /** A stable, machine-readable code; see `DEFAULT_CODES` for the status mapping. */
  code: string;
  /** The human message a screen shows; an array only for field validation. */
  message: string | string[];
  method: string;
  path: string;
  /** The `x-request-id` this request carried, or `null` if none reached us. */
  requestId: string | null;
  timestamp: string;
};

/**
 * The fallback code per status, used when an exception carries no `code` of its
 * own. Business refusals may attach `{ code: 'RIDE_ALREADY_PAID' }` to their
 * exception response and it wins here; nothing does yet, which is why the map is
 * the common path rather than a relic.
 */
const DEFAULT_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'METHOD_NOT_ALLOWED',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_ERROR',
  503: 'SERVICE_UNAVAILABLE',
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const requestId = headerValue(request.headers[REQUEST_ID_HEADER]);
    const message = messageFor(exception, status);

    const envelope: ErrorEnvelope = {
      statusCode: status,
      code: codeFor(exception, status),
      message,
      method: request.method,
      path: request.originalUrl || request.url,
      requestId,
      timestamp: new Date().toISOString(),
    };

    if (status >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
      // Only an unexpected fault carries a stack into the log. A 4xx is a client
      // mistake the access log already records with the same request id; logging
      // its stack too would bury the faults that actually need a person.
      const stack = exception instanceof Error ? exception.stack : undefined;
      this.logger.error(
        `${request.method} ${envelope.path} -> ${status} rid=${requestId ?? '-'} ${asText(message)}`,
        stack,
      );
    }

    response.status(status).json(envelope);
  }
}

/** The exception's own `code`, when it attached one, else the status fallback. */
function codeFor(exception: unknown, status: number): string {
  if (exception instanceof HttpException) {
    const response = exception.getResponse();
    if (typeof response === 'object' && response !== null) {
      const code = (response as Record<string, unknown>)['code'];
      if (typeof code === 'string' && code.length > 0) {
        return code;
      }
    }
  }

  return DEFAULT_CODES[status] ?? 'ERROR';
}

/**
 * The message a client may read.
 *
 * A 5xx is replaced wholesale, and every other exception is unwrapped from the
 * two shapes Nest produces: a string response (`throw new NotFoundException('…')`)
 * and an object response whose `message` is a string or the validation array.
 */
function messageFor(exception: unknown, status: number): string | string[] {
  if (status >= Number(HttpStatus.INTERNAL_SERVER_ERROR)) {
    return 'Something went wrong on our side. Please try again.';
  }

  if (exception instanceof HttpException) {
    const response = exception.getResponse();
    if (typeof response === 'string') {
      return response;
    }
    if (typeof response === 'object' && response !== null) {
      const raw = (response as Record<string, unknown>)['message'];
      if (typeof raw === 'string') {
        return raw;
      }
      const messages = asStringArray(raw);
      if (messages) {
        return messages;
      }
    }
    return exception.message;
  }

  return 'Request failed.';
}

/** Narrow an unknown to a non-empty `string[]`, or `null`. */
function asStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const strings: string[] = [];
  for (const item of value as unknown[]) {
    if (typeof item === 'string') {
      strings.push(item);
    }
  }

  return strings.length > 0 ? strings : null;
}

/** The request-id header as a single string, or `null` when it is absent. */
function headerValue(value: string | string[] | undefined): string | null {
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    return value[0];
  }
  return null;
}

/** A message flattened for one log line. */
function asText(message: string | string[]): string {
  return Array.isArray(message) ? message.join(' ') : message;
}
