import type { Pool } from 'pg';
import { ConflictError } from '../../errors/AppError';
import type { UserRole } from '../../types/express';
import type { CreateUserInput, UserRecord, UserRepository } from './auth.repository';

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: Date;
}

function mapUserRow(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    createdAt: row.created_at,
  };
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: string }).code === '23505';
}

export class PgUserRepository implements UserRepository {
  constructor(private readonly pool: Pool) {}

  async create(input: CreateUserInput): Promise<UserRecord> {
    try {
      const result = await this.pool.query<UserRow>(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING id, name, email, password_hash, role, created_at`,
        [input.name, input.email, input.passwordHash, input.role],
      );
      const row = result.rows[0];
      if (!row) {
        throw new Error('Failed to insert user');
      }
      return mapUserRow(row);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictError('EMAIL_EXISTS', 'Email is already registered');
      }
      throw err;
    }
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT id, name, email, password_hash, role, created_at
       FROM users
       WHERE email = $1`,
      [email],
    );
    const row = result.rows[0];
    return row ? mapUserRow(row) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const result = await this.pool.query<UserRow>(
      `SELECT id, name, email, password_hash, role, created_at
       FROM users
       WHERE id = $1`,
      [id],
    );
    const row = result.rows[0];
    return row ? mapUserRow(row) : null;
  }

  async upsertAdmin(input: {
    name: string;
    email: string;
    passwordHash: string;
  }): Promise<UserRecord> {
    const result = await this.pool.query<UserRow>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (email) DO UPDATE
         SET name = EXCLUDED.name,
             password_hash = EXCLUDED.password_hash,
             role = 'admin'
       RETURNING id, name, email, password_hash, role, created_at`,
      [input.name, input.email, input.passwordHash],
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('Failed to upsert admin user');
    }
    return mapUserRow(row);
  }
}
