import { z } from 'zod';

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  password: z
    .string()
    .refine(
      (pw) => {
        const bytes = Buffer.byteLength(pw, 'utf8');
        return bytes >= 8 && bytes <= 72;
      },
      { message: 'Password must be between 8 and 72 bytes' },
    ),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
