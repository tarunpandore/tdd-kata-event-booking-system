import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import {
  ConflictError,
  InvalidCredentialsError,
  UnauthenticatedError,
} from '../../src/errors/AppError';
import { computeCsrfToken } from '../../src/middleware/csrf';
import { registerSchema, loginSchema } from '../../src/modules/auth/auth.schema';
import { AuthService } from '../../src/modules/auth/auth.service';
import type { UserRecord, UserRepository } from '../../src/modules/auth/auth.repository';

const JWT_SECRET = 'test-secret-key-at-least-32-bytes-long';

function makeRepo(overrides: Partial<UserRepository> = {}): UserRepository {
  return {
    create: jest.fn(),
    findByEmail: jest.fn(),
    findById: jest.fn(),
    upsertAdmin: jest.fn(),
    ...overrides,
  };
}

describe('auth schemas', () => {
  it('normalizes email and strips unknown role on register', () => {
    const parsed = registerSchema.parse({
      name: '  Alice  ',
      email: '  Alice@Example.COM ',
      password: 'password123',
      role: 'admin',
    });
    expect(parsed).toEqual({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });
    expect('role' in parsed).toBe(false);
  });

  it('rejects passwords shorter than 8 bytes or longer than 72 bytes', () => {
    expect(() =>
      registerSchema.parse({ name: 'Alice', email: 'a@b.com', password: 'short' }),
    ).toThrow();
    expect(() =>
      registerSchema.parse({ name: 'Alice', email: 'a@b.com', password: 'a'.repeat(73) }),
    ).toThrow();
    expect(() =>
      registerSchema.parse({ name: 'Alice', email: 'a@b.com', password: 'é'.repeat(37) }),
    ).toThrow();
  });

  it('normalizes email on login', () => {
    const parsed = loginSchema.parse({ email: ' User@Example.COM ', password: 'secret' });
    expect(parsed.email).toBe('user@example.com');
  });
});

describe('AuthService', () => {
  it('registers a user with role=user and hashed password, omitting passwordHash in result', async () => {
    const created: UserRecord = {
      id: 'u-1',
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'hashed',
      role: 'user',
      createdAt: new Date('2026-01-01T00:00:00Z'),
    };
    const repo = makeRepo({ create: jest.fn().mockResolvedValue(created) });
    const service = new AuthService(repo, { jwtSecret: JWT_SECRET, jwtExpiresIn: '4h', bcryptRounds: 4 });

    const result = await service.register({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });

    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Alice',
        email: 'alice@example.com',
        role: 'user',
      }),
    );
    const createArg = (repo.create as jest.Mock).mock.calls[0][0] as { passwordHash: string };
    expect(createArg.passwordHash).not.toBe('password123');
    expect(await bcrypt.compare('password123', createArg.passwordHash)).toBe(true);
    expect(result).toEqual({
      id: 'u-1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'user',
      createdAt: created.createdAt,
    });
    expect('passwordHash' in result).toBe(false);
  });

  it('propagates EMAIL_EXISTS conflict on duplicate registration', async () => {
    const repo = makeRepo({
      create: jest.fn().mockRejectedValue(new ConflictError('EMAIL_EXISTS', 'Email already exists')),
    });
    const service = new AuthService(repo, { jwtSecret: JWT_SECRET, jwtExpiresIn: '4h', bcryptRounds: 4 });

    await expect(
      service.register({ name: 'Alice', email: 'alice@example.com', password: 'password123' }),
    ).rejects.toThrow(ConflictError);
  });

  it('runs dummy bcrypt compare and throws InvalidCredentialsError for unknown email', async () => {
    const compareSpy = jest.spyOn(bcrypt, 'compare');
    const repo = makeRepo({ findByEmail: jest.fn().mockResolvedValue(null) });
    const service = new AuthService(repo, { jwtSecret: JWT_SECRET, jwtExpiresIn: '4h', bcryptRounds: 4 });

    await expect(
      service.login({ email: 'nobody@example.com', password: 'password123' }),
    ).rejects.toThrow(InvalidCredentialsError);
    expect(compareSpy).toHaveBeenCalledTimes(1);
    compareSpy.mockRestore();
  });

  it('throws InvalidCredentialsError for wrong password', async () => {
    const passwordHash = await bcrypt.hash('correct-password', 4);
    const repo = makeRepo({
      findByEmail: jest.fn().mockResolvedValue({
        id: 'u-1',
        name: 'Alice',
        email: 'alice@example.com',
        passwordHash,
        role: 'user',
        createdAt: new Date(),
      }),
    });
    const service = new AuthService(repo, { jwtSecret: JWT_SECRET, jwtExpiresIn: '4h', bcryptRounds: 4 });

    await expect(
      service.login({ email: 'alice@example.com', password: 'wrong-password' }),
    ).rejects.toThrow(InvalidCredentialsError);
  });

  it('returns user, HS256 token with sub+jti, and matching csrfToken on valid login', async () => {
    const passwordHash = await bcrypt.hash('correct-password', 4);
    const repo = makeRepo({
      findByEmail: jest.fn().mockResolvedValue({
        id: 'u-1',
        name: 'Alice',
        email: 'alice@example.com',
        passwordHash,
        role: 'admin',
        createdAt: new Date('2026-01-01T00:00:00Z'),
      }),
    });
    const service = new AuthService(repo, { jwtSecret: JWT_SECRET, jwtExpiresIn: '4h', bcryptRounds: 4 });

    const res = await service.login({ email: 'alice@example.com', password: 'correct-password' });
    const decoded = jwt.verify(res.token, JWT_SECRET) as jwt.JwtPayload;

    expect(decoded.sub).toBe('u-1');
    expect(typeof decoded.jti).toBe('string');
    expect(res.csrfToken).toBe(computeCsrfToken(JWT_SECRET, decoded.jti as string));
    expect(res.user.role).toBe('admin');
    expect('passwordHash' in res.user).toBe(false);
  });

  it('returns user and csrfToken for me(), or UnauthenticatedError if missing', async () => {
    const repo = makeRepo({
      findById: jest
        .fn()
        .mockResolvedValueOnce({
          id: 'u-1',
          name: 'Alice',
          email: 'alice@example.com',
          passwordHash: 'hash',
          role: 'user',
          createdAt: new Date('2026-01-01T00:00:00Z'),
        })
        .mockResolvedValueOnce(null),
    });
    const service = new AuthService(repo, { jwtSecret: JWT_SECRET, jwtExpiresIn: '4h', bcryptRounds: 4 });

    const meRes = await service.me('u-1', 'jti-123');
    expect(meRes.user.id).toBe('u-1');
    expect(meRes.csrfToken).toBe(computeCsrfToken(JWT_SECRET, 'jti-123'));

    await expect(service.me('u-missing', 'jti-123')).rejects.toThrow(UnauthenticatedError);
  });
});
