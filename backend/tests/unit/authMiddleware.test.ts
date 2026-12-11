import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  CsrfInvalidError,
  ForbiddenError,
  OriginNotAllowedError,
  UnauthenticatedError,
} from '../../src/errors/AppError';
import { originGuard } from '../../src/middleware/originGuard';
import { authenticate } from '../../src/middleware/authenticate';
import { computeCsrfToken, csrf } from '../../src/middleware/csrf';
import { requireRole } from '../../src/middleware/requireRole';

const JWT_SECRET = 'test-secret-key-at-least-32-bytes-long';
const COOKIE_NAME = 'auth_token';

function mockRes(): Response {
  return {} as Response;
}

describe('originGuard', () => {
  const guard = originGuard(['http://localhost:5173']);

  it('allows safe methods regardless of Origin', () => {
    const next = jest.fn() as NextFunction;
    guard({ method: 'GET', headers: { origin: 'https://evil.example' } } as Request, mockRes(), next);
    expect(next).toHaveBeenCalledWith();
  });

  it('allows unsafe methods when Origin is absent or allow-listed', () => {
    const next1 = jest.fn() as NextFunction;
    guard({ method: 'POST', headers: {} } as Request, mockRes(), next1);
    expect(next1).toHaveBeenCalledWith();

    const next2 = jest.fn() as NextFunction;
    guard({ method: 'POST', headers: { origin: 'http://localhost:5173' } } as Request, mockRes(), next2);
    expect(next2).toHaveBeenCalledWith();
  });

  it('rejects unsafe methods with disallowed Origin', () => {
    const next = jest.fn() as NextFunction;
    guard({ method: 'POST', headers: { origin: 'https://evil.example' } } as Request, mockRes(), next);
    expect(next).toHaveBeenCalledWith(expect.any(OriginNotAllowedError));
  });
});

describe('authenticate', () => {
  const user = { id: 'user-1', role: 'user' as const };
  const findUserById = jest.fn();

  beforeEach(() => {
    findUserById.mockReset();
  });

  it('authenticates via Bearer token and loads user by id', async () => {
    findUserById.mockResolvedValue(user);
    const token = jwt.sign({ sub: 'user-1', jti: 'jti-1' }, JWT_SECRET, { expiresIn: '1h' });
    const req = {
      headers: { authorization: `Bearer ${token}` },
      cookies: {},
    } as unknown as Request;
    const next = jest.fn() as NextFunction;

    await authenticate({ jwtSecret: JWT_SECRET, cookieName: COOKIE_NAME, findUserById })(
      req,
      mockRes(),
      next,
    );

    expect(findUserById).toHaveBeenCalledWith('user-1');
    expect(req.user).toEqual({ id: 'user-1', role: 'user' });
    expect(req.auth).toEqual({ transport: 'bearer', jti: 'jti-1' });
    expect(next).toHaveBeenCalledWith();
  });

  it('authenticates via HttpOnly cookie when Bearer is absent', async () => {
    findUserById.mockResolvedValue(user);
    const token = jwt.sign({ sub: 'user-1', jti: 'jti-2' }, JWT_SECRET, { expiresIn: '1h' });
    const req = {
      headers: {},
      cookies: { [COOKIE_NAME]: token },
    } as unknown as Request;
    const next = jest.fn() as NextFunction;

    await authenticate({ jwtSecret: JWT_SECRET, cookieName: COOKIE_NAME, findUserById })(
      req,
      mockRes(),
      next,
    );

    expect(req.auth).toEqual({ transport: 'cookie', jti: 'jti-2' });
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects missing, invalid, or deleted-user tokens with UnauthenticatedError', async () => {
    const mw = authenticate({ jwtSecret: JWT_SECRET, cookieName: COOKIE_NAME, findUserById });

    const nextMissing = jest.fn() as NextFunction;
    await mw({ headers: {}, cookies: {} } as unknown as Request, mockRes(), nextMissing);
    expect(nextMissing).toHaveBeenCalledWith(expect.any(UnauthenticatedError));

    const nextBad = jest.fn() as NextFunction;
    await mw(
      { headers: { authorization: 'Bearer invalid.jwt.token' }, cookies: {} } as unknown as Request,
      mockRes(),
      nextBad,
    );
    expect(nextBad).toHaveBeenCalledWith(expect.any(UnauthenticatedError));

    findUserById.mockResolvedValue(null);
    const token = jwt.sign({ sub: 'deleted-user', jti: 'jti-3' }, JWT_SECRET, { expiresIn: '1h' });
    const nextDeleted = jest.fn() as NextFunction;
    await mw(
      { headers: { authorization: `Bearer ${token}` }, cookies: {} } as unknown as Request,
      mockRes(),
      nextDeleted,
    );
    expect(nextDeleted).toHaveBeenCalledWith(expect.any(UnauthenticatedError));
  });
});

describe('csrf', () => {
  const mw = csrf(JWT_SECRET);

  it('allows safe methods and Bearer-authenticated unsafe requests', () => {
    const nextSafe = jest.fn() as NextFunction;
    mw({ method: 'GET', headers: {}, auth: { transport: 'cookie', jti: 'j1' } } as unknown as Request, mockRes(), nextSafe);
    expect(nextSafe).toHaveBeenCalledWith();

    const nextBearer = jest.fn() as NextFunction;
    mw({ method: 'POST', headers: {}, auth: { transport: 'bearer', jti: 'j1' } } as unknown as Request, mockRes(), nextBearer);
    expect(nextBearer).toHaveBeenCalledWith();
  });

  it('validates X-CSRF-Token for cookie-authenticated unsafe requests', () => {
    const token = computeCsrfToken(JWT_SECRET, 'j1');
    const nextOk = jest.fn() as NextFunction;
    mw(
      { method: 'POST', headers: { 'x-csrf-token': token }, auth: { transport: 'cookie', jti: 'j1' } } as unknown as Request,
      mockRes(),
      nextOk,
    );
    expect(nextOk).toHaveBeenCalledWith();

    const nextMissing = jest.fn() as NextFunction;
    mw({ method: 'POST', headers: {}, auth: { transport: 'cookie', jti: 'j1' } } as unknown as Request, mockRes(), nextMissing);
    expect(nextMissing).toHaveBeenCalledWith(expect.any(CsrfInvalidError));

    const nextForeign = jest.fn() as NextFunction;
    mw(
      {
        method: 'POST',
        headers: { 'x-csrf-token': computeCsrfToken(JWT_SECRET, 'other-jti') },
        auth: { transport: 'cookie', jti: 'j1' },
      } as unknown as Request,
      mockRes(),
      nextForeign,
    );
    expect(nextForeign).toHaveBeenCalledWith(expect.any(CsrfInvalidError));
  });
});

describe('requireRole', () => {
  const adminOnly = requireRole('admin');

  it('rejects unauthenticated with 401 and non-admin with 403', () => {
    const nextUnauth = jest.fn() as NextFunction;
    adminOnly({} as Request, mockRes(), nextUnauth);
    expect(nextUnauth).toHaveBeenCalledWith(expect.any(UnauthenticatedError));

    const nextForbidden = jest.fn() as NextFunction;
    adminOnly({ user: { id: 'u1', role: 'user' } } as unknown as Request, mockRes(), nextForbidden);
    expect(nextForbidden).toHaveBeenCalledWith(expect.any(ForbiddenError));

    const nextOk = jest.fn() as NextFunction;
    adminOnly({ user: { id: 'a1', role: 'admin' } } as unknown as Request, mockRes(), nextOk);
    expect(nextOk).toHaveBeenCalledWith();
  });
});
