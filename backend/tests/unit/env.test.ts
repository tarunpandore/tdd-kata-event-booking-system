import { parseEnv } from '../../src/config/env';

const VALID_SECRET = 'a-very-secure-secret-key-at-least-32-bytes';

describe('parseEnv', () => {
  it('parses a valid development environment with defaults', () => {
    const config = parseEnv({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgres://user:pass@localhost:5432/dev_db',
      JWT_SECRET: VALID_SECRET,
      CORS_ORIGINS: 'http://localhost:5173, https://app.example.com',
    });

    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(3000);
    expect(config.jwtSecret).toBe(VALID_SECRET);
    expect(config.jwtExpiresIn).toBe('4h');
    expect(config.cookieName).toBe('auth_token');
    expect(config.cookieSecure).toBe(false);
    expect(config.cookieSameSite).toBe('Strict');
    expect(config.corsOrigins).toEqual(['http://localhost:5173', 'https://app.example.com']);
    expect(config.rateLimitEnabled).toBe(true);
    expect(config.loginRateLimitMax).toBe(20);
    expect(config.loginRateLimitWindowMs).toBe(900000);
    expect(config.registerRateLimitMax).toBe(20);
    expect(config.registerRateLimitWindowMs).toBe(3600000);
  });

  it('rejects JWT_SECRET shorter than 32 bytes', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        DATABASE_URL: 'postgres://user:pass@localhost:5432/dev_db',
        JWT_SECRET: 'too-short',
        CORS_ORIGINS: 'http://localhost:5173',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('requires DATABASE_URL outside test, and allows omitting it in test', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        JWT_SECRET: VALID_SECRET,
        CORS_ORIGINS: 'http://localhost:5173',
      }),
    ).toThrow(/DATABASE_URL/);

    const testConfig = parseEnv({
      NODE_ENV: 'test',
      TEST_DATABASE_URL: 'postgres://test:test@localhost:54329/ticketing_test',
      JWT_SECRET: VALID_SECRET,
      CORS_ORIGINS: 'http://localhost:5173',
      RATE_LIMIT_ENABLED: 'false',
    });
    expect(testConfig.nodeEnv).toBe('test');
    expect(testConfig.rateLimitEnabled).toBe(false);
  });

  it('requires COOKIE_SECURE=true in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgres://user:pass@localhost:5432/prod_db',
        JWT_SECRET: VALID_SECRET,
        CORS_ORIGINS: 'https://app.example.com',
        COOKIE_SECURE: 'false',
      }),
    ).toThrow(/COOKIE_SECURE/);
  });

  it('rejects COOKIE_SAMESITE=None when COOKIE_SECURE is false', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        DATABASE_URL: 'postgres://user:pass@localhost:5432/dev_db',
        JWT_SECRET: VALID_SECRET,
        CORS_ORIGINS: 'http://localhost:5173',
        COOKIE_SAMESITE: 'None',
        COOKIE_SECURE: 'false',
      }),
    ).toThrow(/COOKIE_SAMESITE/);
  });
});
