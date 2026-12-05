import { EnvironmentVariables, NodeEnv } from './env.validation';

export type AppConfiguration = {
  app: {
    env: NodeEnv;
    port: number;
    corsOrigin: string;
    trustProxy: number;
  };
  database: {
    url?: string;
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
    ssl: boolean;
  };
  jwt: {
    secret: string;
    expiresIn: string;
  };
  security: {
    rateLimitTtlMs: number;
    rateLimitMax: number;
  };
  seed: {
    demoScenario: boolean;
  };
};

export function buildConfiguration(
  env: EnvironmentVariables,
): AppConfiguration {
  return {
    app: {
      env: env.NODE_ENV,
      port: env.PORT,
      corsOrigin: env.CORS_ORIGIN,
      trustProxy: env.TRUST_PROXY,
    },
    database: {
      url: env.DATABASE_URL || undefined,
      host: env.DATABASE_HOST,
      port: env.DATABASE_PORT,
      username: env.DATABASE_USER,
      password: env.DATABASE_PASSWORD,
      database: env.DATABASE_NAME,
      ssl: env.DATABASE_SSL,
    },
    jwt: {
      secret: env.JWT_SECRET,
      expiresIn: env.JWT_EXPIRES_IN,
    },
    security: {
      rateLimitTtlMs: env.RATE_LIMIT_TTL_MS,
      rateLimitMax: env.RATE_LIMIT_MAX,
    },
    seed: {
      demoScenario: env.SEED_DEMO_SCENARIO === 'true',
    },
  };
}
