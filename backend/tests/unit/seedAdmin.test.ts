import bcrypt from 'bcrypt';
import type { UserRepository } from '../../src/modules/auth/auth.repository';
import { seedAdmin } from '../../src/modules/auth/seedAdmin';

function makeRepo(overrides: Partial<UserRepository> = {}): UserRepository {
  return {
    create: jest.fn(),
    findByEmail: jest.fn(),
    findById: jest.fn(),
    upsertAdmin: jest.fn(),
    ...overrides,
  };
}

describe('seedAdmin', () => {
  it('refuses to run when NODE_ENV is test', async () => {
    const repo = makeRepo();
    await expect(
      seedAdmin(
        {
          NODE_ENV: 'test',
          ADMIN_EMAIL: 'admin@example.com',
          ADMIN_PASSWORD: 'admin-password-123',
        },
        repo,
      ),
    ).rejects.toThrow(/NODE_ENV=test/);
  });

  it('requires ADMIN_EMAIL and valid 8-72 byte ADMIN_PASSWORD', async () => {
    const repo = makeRepo();
    await expect(
      seedAdmin({ NODE_ENV: 'development', ADMIN_EMAIL: '', ADMIN_PASSWORD: 'password123' }, repo),
    ).rejects.toThrow(/ADMIN_EMAIL/);

    await expect(
      seedAdmin({ NODE_ENV: 'development', ADMIN_EMAIL: 'a@b.com', ADMIN_PASSWORD: 'short' }, repo),
    ).rejects.toThrow(/ADMIN_PASSWORD/);
  });

  it('hashes ADMIN_PASSWORD and upserts admin with normalized email', async () => {
    const upsertAdmin = jest.fn().mockResolvedValue({
      id: 'admin-1',
      name: 'Admin',
      email: 'admin@example.com',
      passwordHash: 'hashed',
      role: 'admin',
      createdAt: new Date(),
    });
    const repo = makeRepo({ upsertAdmin });

    const res = await seedAdmin(
      {
        NODE_ENV: 'development',
        ADMIN_EMAIL: '  Admin@Example.COM ',
        ADMIN_PASSWORD: 'admin-password-123',
      },
      repo,
    );

    expect(upsertAdmin).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Admin',
        email: 'admin@example.com',
      }),
    );
    const arg = upsertAdmin.mock.calls[0][0] as { passwordHash: string };
    expect(await bcrypt.compare('admin-password-123', arg.passwordHash)).toBe(true);
    expect(res).toEqual({ id: 'admin-1', email: 'admin@example.com', role: 'admin' });
  });
});
