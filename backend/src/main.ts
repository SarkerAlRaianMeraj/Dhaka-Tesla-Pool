import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createApp } from './app.factory';
import { INSECURE_DEV_JWT_SECRET } from './config/env.validation';

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const config = app.get(ConfigService);

  const port = config.get<number>('app.port');
  if (port === undefined) {
    throw new Error('app.port must be configured');
  }

  const jwtSecret = config.get<string>('jwt.secret');
  // Production refuses this secret outright, so reaching here means development
  // or test. It is still worth shouting about: a developer who never opens .env
  // would otherwise ship a publicly known signing key without realising it.
  if (jwtSecret === INSECURE_DEV_JWT_SECRET) {
    new Logger('Bootstrap').warn(
      'JWT_SECRET is the built-in development secret. Anyone who has read this repository can forge a session cookie. Do not run a deployed instance this way.',
    );
  }

  if (config.get<string>('app.env') === 'production') {
    if (!jwtSecret || jwtSecret.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters in production');
    }
    if (
      jwtSecret === INSECURE_DEV_JWT_SECRET ||
      jwtSecret === 'change-me-to-a-long-random-string-at-least-32-chars'
    ) {
      throw new Error('JWT_SECRET cannot use the default/placeholder value in production');
    }
  }

  await app.listen(port, '0.0.0.0');

  new Logger('Bootstrap').log(
    `Dhaka Tesla Pool API ready on http://localhost:${port}/api/v1 [${config.get<string>('app.env')}]`,
  );
}

void bootstrap();
