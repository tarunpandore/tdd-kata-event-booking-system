import dotenv from 'dotenv';
import { parseEnv } from './config/env';

dotenv.config();
import { createPool } from './db/pool';
import { PgUserRepository } from './modules/auth/auth.pg.repository';
import { createApp } from './app';

function start(): void {
  const config = parseEnv(process.env);
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL is required to start the server');
  }

  const pool = createPool(config.databaseUrl);
  const userRepo = new PgUserRepository(pool);
  const app = createApp(config, { userRepo });

  const server = app.listen(config.port, () => {
    console.log(`Server listening on port ${config.port}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      void pool.end().then(() => process.exit(0));
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
