import { AppConfiguration } from './configuration';

export type DatabaseConnection =
  | { url: string }
  | {
      host: string;
      port: number;
      username: string;
      password: string;
      database: string;
    };

/**
 * Where to connect, in the one shape TypeORM should see (D43).
 *
 * TypeORM lets `host`, `port`, `username` and friends *override* the matching
 * parts of `url`, and every one of those has a default here. Passing both would
 * silently connect to `localhost` with a Render URL sitting unused beside it, so
 * a connection string is passed alone or not at all.
 */
export function databaseConnection(
  database: AppConfiguration['database'],
): DatabaseConnection {
  if (database.url) {
    return { url: database.url };
  }
  return {
    host: database.host,
    port: database.port,
    username: database.username,
    password: database.password,
    database: database.database,
  };
}
