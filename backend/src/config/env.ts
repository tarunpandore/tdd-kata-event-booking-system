import { z } from 'zod';

export type NodeEnv = 'development' | 'test' | 'production';
export type CookieSameSite = 'Strict' | 'Lax' | 'None';

export interface AppConfig {
  nodeEnv: NodeEnv;
  port: number;
  databaseUrl: string | undefined;
  testDatabaseUrl: string | undefined;
  jwtSecret: string;
  jwtExpiresIn: string;
  cookieName: string;
  cookieSecure: boolean;
  cookieSameSite: CookieSameSite;
  corsOrigins: string[];
  trustProxy: boolean | number;
  rateLimitEnabled: boolean;
  loginRateLimitMax: number;
  loginRateLimitWindowMs: number;
  registerRateLimitMax: number;
  registerRateLimitWindowMs: number;
}

const boolFromEnv = (defaultValue: boolean) =>
  z
    .string()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === '') return defaultValue;
      const lower = val.trim().toLowerCase();
      if (lower === 'true') return true;
      if (lower === 'false') return false;
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Expected boolean string, got "${val}"` });
      return z.NEVER;
    });

const positiveIntFromEnv = (defaultValue: number) =>
  z
    .string()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === '') return defaultValue;
      const parsed = Number(val);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Expected positive integer, got "${val}"` });
        return z.NEVER;
      }
      return parsed;
    });

const trustProxySchema = z
  .string()
  .optional()
  .transform((val, ctx) => {
    if (val === undefined || val === '') return false;
    const lower = val.trim().toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
    const hops = Number(val);
    if (Number.isInteger(hops) && hops >= 0) return hops;
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Invalid TRUST_PROXY value "${val}"` });
    return z.NEVER;
  });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: positiveIntFromEnv(3000),
    DATABASE_URL: z.string().optional(),
    TEST_DATABASE_URL: z.string().optional(),
    JWT_SECRET: z
      .string({ message: 'JWT_SECRET is required' })
      .refine((s) => Buffer.byteLength(s, 'utf8') >= 32, {
        message: 'JWT_SECRET must be at least 32 bytes',
      }),
    JWT_EXPIRES_IN: z.string().min(1).default('4h'),
    COOKIE_NAME: z.string().min(1).default('auth_token'),
    COOKIE_SECURE: boolFromEnv(false),
    COOKIE_SAMESITE: z.enum(['Strict', 'Lax', 'None']).default('Strict'),
    CORS_ORIGINS: z
      .string({ message: 'CORS_ORIGINS is required' })
      .transform((val) =>
        val
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      )
      .refine((arr) => arr.length > 0, { message: 'CORS_ORIGINS must contain at least one origin' }),
    TRUST_PROXY: trustProxySchema,
    RATE_LIMIT_ENABLED: boolFromEnv(true),
    LOGIN_RATE_LIMIT_MAX: positiveIntFromEnv(20),
    LOGIN_RATE_LIMIT_WINDOW_MS: positiveIntFromEnv(900_000),
    REGISTER_RATE_LIMIT_MAX: positiveIntFromEnv(20),
    REGISTER_RATE_LIMIT_WINDOW_MS: positiveIntFromEnv(3_600_000),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== 'test' && !data.DATABASE_URL?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL is required when NODE_ENV is not test',
      });
    }
    if (data.NODE_ENV === 'production' && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true in production',
      });
    }
    if (data.COOKIE_SAMESITE === 'None' && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SAMESITE'],
        message: 'COOKIE_SAMESITE=None requires COOKIE_SECURE=true',
      });
    }
  });

/**
 * Parses and validates environment variables into a strongly typed AppConfig.
 * Throws a descriptive Error if any required variable is missing or unsafe.
 */
export function parseEnv(raw: Record<string, string | undefined>): AppConfig {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const d = result.data;
  return {
    nodeEnv: d.NODE_ENV,
    port: d.PORT,
    databaseUrl: d.DATABASE_URL?.trim() || undefined,
    testDatabaseUrl: d.TEST_DATABASE_URL?.trim() || undefined,
    jwtSecret: d.JWT_SECRET,
    jwtExpiresIn: d.JWT_EXPIRES_IN,
    cookieName: d.COOKIE_NAME,
    cookieSecure: d.COOKIE_SECURE,
    cookieSameSite: d.COOKIE_SAMESITE,
    corsOrigins: d.CORS_ORIGINS,
    trustProxy: d.TRUST_PROXY,
    rateLimitEnabled: d.RATE_LIMIT_ENABLED,
    loginRateLimitMax: d.LOGIN_RATE_LIMIT_MAX,
    loginRateLimitWindowMs: d.LOGIN_RATE_LIMIT_WINDOW_MS,
    registerRateLimitMax: d.REGISTER_RATE_LIMIT_MAX,
    registerRateLimitWindowMs: d.REGISTER_RATE_LIMIT_WINDOW_MS,
  };
}
