import { buildConfiguration } from './configuration';
import { databaseConnection } from './database-connection';
import { validateEnv } from './env.validation';

const connectionFor = (env: Record<string, string>) =>
  databaseConnection(buildConfiguration(validateEnv(env)).database);

describe('databaseConnection (D43)', () => {
  it('uses DATABASE_URL alone, so the localhost defaults cannot override it', () => {
    const url = 'postgresql://pool:secret@dpg-abc123-a/dhaka_tesla_pool';

    expect(connectionFor({ DATABASE_URL: url })).toEqual({ url });
  });

  it('falls back to the discrete variables when no URL is given', () => {
    expect(
      connectionFor({
        DATABASE_HOST: 'db',
        DATABASE_PORT: '5432',
        DATABASE_USER: 'postgres',
        DATABASE_PASSWORD: 'pw',
        DATABASE_NAME: 'dhaka_tesla_pool',
      }),
    ).toEqual({
      host: 'db',
      port: 5432,
      username: 'postgres',
      password: 'pw',
      database: 'dhaka_tesla_pool',
    });
  });

  it('treats an empty DATABASE_URL as absent', () => {
    expect(connectionFor({ DATABASE_URL: '' })).toHaveProperty(
      'host',
      'localhost',
    );
  });
});
