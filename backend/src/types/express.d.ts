export type UserRole = 'user' | 'admin';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: UserRole;
      };
      auth?: {
        transport: 'bearer' | 'cookie';
        jti: string;
      };
    }
  }
}

export {};
