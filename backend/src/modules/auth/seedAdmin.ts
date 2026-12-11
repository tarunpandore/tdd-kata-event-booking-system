import bcrypt from 'bcrypt';
import { z } from 'zod';
import type { UserRepository } from './auth.repository';

const seedSchema = z.object({
  ADMIN_EMAIL: z.string().trim().toLowerCase().email('ADMIN_EMAIL must be a valid email'),
  ADMIN_PASSWORD: z
    .string()
    .refine(
      (pw) => {
        const bytes = Buffer.byteLength(pw, 'utf8');
        return bytes >= 8 && bytes <= 72;
      },
      { message: 'ADMIN_PASSWORD must be between 8 and 72 bytes' },
    ),
});

export interface SeedAdminResult {
  id: string;
  email: string;
  role: 'user' | 'admin';
}

/**
 * Idempotently provisions the admin user from environment variables.
 * Refuses to run in NODE_ENV=test and never logs or returns the password.
 */
export async function seedAdmin(
  env: Record<string, string | undefined>,
  userRepo: UserRepository,
): Promise<SeedAdminResult> {
  if (env.NODE_ENV === 'test') {
    throw new Error('Refusing to run admin seed when NODE_ENV=test');
  }

  const parsed = seedSchema.safeParse({
    ADMIN_EMAIL: env.ADMIN_EMAIL,
    ADMIN_PASSWORD: env.ADMIN_PASSWORD,
  });
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid admin seed configuration: ${details}`);
  }

  const passwordHash = await bcrypt.hash(parsed.data.ADMIN_PASSWORD, 10);
  const admin = await userRepo.upsertAdmin({
    name: 'Admin',
    email: parsed.data.ADMIN_EMAIL,
    passwordHash,
  });

  return {
    id: admin.id,
    email: admin.email,
    role: admin.role,
  };
}
