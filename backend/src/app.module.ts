import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { RequestLoggingMiddleware } from './common/middleware/request-logging.middleware';
import { RATE_LIMIT_MESSAGE } from './common/throttling';
import { AppConfiguration, buildConfiguration } from './config/configuration';
import { NodeEnv, validateEnv } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { MatchingModule } from './matching/matching.module';
import { PaymentModule } from './payment/payment.module';
import { PoolModule } from './pool/pool.module';
import { RatingModule } from './rating/rating.module';
import { RideModule } from './ride/ride.module';
import { TeslaModule } from './tesla/tesla.module';
import { ZoneModule } from './zone/zone.module';

export const configurationFactory = (): AppConfiguration =>
  buildConfiguration(validateEnv(process.env));

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [configurationFactory],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        host: config.get<string>('database.host'),
        port: config.get<number>('database.port'),
        username: config.get<string>('database.username'),
        password: config.get<string>('database.password'),
        database: config.get<string>('database.database'),
        ssl: (() => {
          const sslEnabled = config.get<boolean>('database.ssl');
          if (!sslEnabled) {
            return false;
          }
          const rejectUnauthorized = config.get<boolean>('database.sslRejectUnauthorized');
          const reject = rejectUnauthorized === undefined ? false : rejectUnauthorized;
          if (config.get<string>('app.env') === 'production' && reject === false) {
            console.warn(
              '[Database] SSL is enabled but certificate validation is disabled (rejectUnauthorized=false). This is insecure in production.',
            );
          }
          return { rejectUnauthorized: reject };
        })(),
        autoLoadEntities: true,
        // Schema only ever changes through a reviewed migration; `synchronize`
        // would happily rewrite tables and is the classic way to lose data.
        synchronize: false,
      }),
    }),
    // D35. `ThrottlerGuard` is registered as an `APP_GUARD` below, so the limit
    // is global by default and a route opts out with `@SkipThrottle()` rather
    // than opting in — a new endpoint is guarded by omission instead of exposed
    // by it. The credentials routes tighten it with `@Throttle(AUTH_THROTTLE)`.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const ttl = config.get<number>('security.rateLimitTtlMs');
        const limit = config.get<number>('security.rateLimitMax');
        if (ttl === undefined || limit === undefined) {
          throw new Error(
            'security.rateLimitTtlMs and rateLimitMax must be set',
          );
        }

        return {
          throttlers: [{ name: 'default', ttl, limit }],
          // The e2e suites deliberately fire bursts from one address — a seat
          // race, a double-submit — and would otherwise be throttled by the very
          // behaviour they exist to prove. Skipping in test keeps the limiter out
          // of the way of correctness tests; the live probe still exercises it.
          skipIf: () => config.get<string>('app.env') === NodeEnv.Test,
          errorMessage: RATE_LIMIT_MESSAGE,
        };
      },
    }),
    HealthModule,
    AuthModule,
    ZoneModule,
    RideModule,
    TeslaModule,
    // Phase 4: owns `pools` and `pool_memberships`, registered alongside the
    // modules that write to them so `autoLoadEntities` knows the schema exists.
    PoolModule,
    // Phase 4: re-derives `REQUESTED`/`MATCHED` after every event that moves a
    // candidate; imported by ride and tesla, registered here so Nest sees it.
    MatchingModule,
    // Phase 6: settles completed rides and owns the simulated wallet (`wallet`
    // controller); registered here so `autoLoadEntities` knows the schema exists.
    PaymentModule,
    // Phase 6: records one rating per completed ride and aggregates a driver's
    // average for their profile.
    RatingModule,
  ],
  providers: [
    // D35. The limiter is the one guard applied to everything, including the
    // routes that carry no controller-level `@UseGuards`. It runs before
    // authentication, so a flood of anonymous requests is capped before any
    // token is verified. `HealthController` opts out with `@SkipThrottle()` so a
    // healthcheck can never be the thing that trips it.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // `*path` rather than `*`: the newer path-to-regexp requires a named
    // wildcard, and `*` only still works through an auto-conversion warning.
    //
    // Order is load-bearing: `RequestIdMiddleware` assigns the id, and
    // `RequestLoggingMiddleware` reads it back for the access line, so the logger
    // must run second or every line would say `rid=-`.
    consumer
      .apply(RequestIdMiddleware, RequestLoggingMiddleware)
      .forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}
