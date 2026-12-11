import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { InvalidCredentialsError, UnauthenticatedError } from '../../errors/AppError';
import { computeCsrfToken } from '../../middleware/csrf';
import type { UserRole } from '../../types/express';
import type { UserRecord, UserRepository } from './auth.repository';
import type { LoginInput, RegisterInput } from './auth.schema';

// Precomputed bcrypt hash used when login email is unknown so timing matches a real compare.
const DUMMY_BCRYPT_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';
const DEFAULT_BCRYPT_ROUNDS = 10;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface AuthServiceOptions {
  jwtSecret: string;
  jwtExpiresIn: string;
  bcryptRounds?: number;
}

export interface LoginResult {
  user: PublicUser;
  token: string;
  csrfToken: string;
}

export interface MeResult {
  user: PublicUser;
  csrfToken: string;
}

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

/**
 * Handles user registration, credential verification, JWT/CSRF issuance,
 * and current-session user lookup.
 */
export class AuthService {
  private readonly bcryptRounds: number;

  constructor(
    private readonly userRepo: UserRepository,
    private readonly options: AuthServiceOptions,
  ) {
    this.bcryptRounds = options.bcryptRounds ?? DEFAULT_BCRYPT_ROUNDS;
  }

  /**
   * Registers a new standard user (`role = 'user'`).
   * Throws ConflictError('EMAIL_EXISTS') if the email is already registered.
   */
  async register(input: RegisterInput): Promise<PublicUser> {
    const passwordHash = await bcrypt.hash(input.password, this.bcryptRounds);
    const created = await this.userRepo.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: 'user',
    });
    return toPublicUser(created);
  }

  /**
   * Authenticates a user by email and password, returning a signed HS256 JWT
   * and a session-bound CSRF token. Throws InvalidCredentialsError on failure.
   */
  async login(input: LoginInput): Promise<LoginResult> {
    const user = await this.userRepo.findByEmail(input.email);
    if (!user) {
      await bcrypt.compare(input.password, DUMMY_BCRYPT_HASH);
      throw new InvalidCredentialsError();
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new InvalidCredentialsError();
    }

    const jti = crypto.randomUUID();
    const token = jwt.sign(
      { sub: user.id, jti },
      this.options.jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn: this.options.jwtExpiresIn as jwt.SignOptions['expiresIn'],
      },
    );
    const csrfToken = computeCsrfToken(this.options.jwtSecret, jti);

    return {
      user: toPublicUser(user),
      token,
      csrfToken,
    };
  }

  /**
   * Loads the authenticated user's profile and derives the session's CSRF token.
   * Throws UnauthenticatedError if the user no longer exists.
   */
  async me(userId: string, jti: string): Promise<MeResult> {
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new UnauthenticatedError();
    }
    return {
      user: toPublicUser(user),
      csrfToken: computeCsrfToken(this.options.jwtSecret, jti),
    };
  }
}
