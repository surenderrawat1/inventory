import 'dotenv/config';
import cors from '@fastify/cors';
import Fastify from 'fastify';
import { createCache } from './cache.js';
import { createPool, ensureDatabase, migrate } from './db.js';
import { registerItemRoutes } from './items-routes.js';

const app = Fastify({
  logger: true
});

await ensureDatabase();
const pool = createPool();
const cache = await createCache();

await app.register(cors, {
  origin: process.env.CORS_ORIGIN || true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type']
});

app.get('/health', async () => {
  const [dbResult] = await pool.query('SELECT 1 AS ok');
  const redisResult = await cache.ping();

  return {
    status: 'ok',
    mysql: dbResult[0].ok === 1,
    redis: redisResult === 'PONG'
  };
});

await migrate(pool);
await registerItemRoutes(app, { pool, cache });

const port = Number(process.env.PORT || 3000);
const host = '0.0.0.0';

const close = async () => {
  await app.close();
  await cache.quit();
  await pool.end();
};

process.on('SIGTERM', close);
process.on('SIGINT', close);

await app.listen({ port, host });
