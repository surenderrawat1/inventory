import { createClient } from 'redis';

const ITEMS_CACHE_KEY = 'inventory:items';

export async function createCache() {
  const redisUrl = process.env.REDIS_URL || buildRedisUrl();
  const client = createClient({
    url: redisUrl,
    database: Number(process.env.REDIS_DB || 0)
  });

  client.on('error', (error) => {
    console.error('Redis error:', error);
  });

  await client.connect();
  return client;
}

export async function getCachedItems(cache) {
  const cached = await cache.get(ITEMS_CACHE_KEY);
  return cached ? JSON.parse(cached) : null;
}

export async function setCachedItems(cache, items) {
  await cache.set(ITEMS_CACHE_KEY, JSON.stringify(items), {
    EX: Number(process.env.CACHE_TTL_SECONDS || 30)
  });
}

export async function clearItemsCache(cache) {
  await cache.del(ITEMS_CACHE_KEY);
}

function buildRedisUrl() {
  const host = process.env.REDIS_HOST || 'localhost';
  const port = process.env.REDIS_PORT || 6379;
  const password = process.env.REDIS_PASSWORD;
  const auth = password ? `:${encodeURIComponent(password)}@` : '';

  return `redis://${auth}${host}:${port}`;
}
