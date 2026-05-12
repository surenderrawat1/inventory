# Learn Node And Fastify From This Project

This guide explains the backend side of the Inventory App. Read it while looking at `api/src`.

## What The API Does

The Fastify API:

1. Loads environment variables.
2. Connects to MySQL.
3. Creates the database and table if needed.
4. Connects to Redis.
5. Enables CORS.
6. Exposes CRUD routes for inventory items.
7. Caches the item list.

## File Responsibilities

```text
api/src
|-- server.js        App startup, CORS, health route, route registration
|-- db.js            MySQL configuration, database creation, table migration
|-- cache.js         Redis connection and cache helpers
`-- items-routes.js  Inventory CRUD routes
```

This is a common backend structure:

- `server.js` wires things together.
- `db.js` owns persistence setup.
- `cache.js` owns cache setup.
- route files own HTTP behavior.

## Server Startup

File: `api/src/server.js`

```js
import 'dotenv/config';
import Fastify from 'fastify';
```

`dotenv/config` loads `api/.env` into `process.env`.

Fastify is created with logging:

```js
const app = Fastify({
  logger: true
});
```

The API then prepares dependencies:

```js
await ensureDatabase();
const pool = createPool();
const cache = await createCache();
```

These dependencies are passed into routes:

```js
await registerItemRoutes(app, { pool, cache });
```

This pattern is dependency injection. Routes do not create their own database connection. They receive the tools they need.

## Listening On Docker

```js
await app.listen({ port, host: '0.0.0.0' });
```

Inside Docker, `0.0.0.0` means "listen on all container network interfaces". Without this, the API may only listen inside the container and not be reachable from the host.

## Environment Variables

The backend reads settings from `process.env`.

Example:

```js
host: process.env.DB_HOST || 'localhost'
```

Why use environment variables:

- Local, staging, and production can use different databases.
- Secrets do not need to be hard-coded.
- Docker Compose can inject settings.

## MySQL Connection Pool

File: `api/src/db.js`

```js
return mysql.createPool({
  host: config.host,
  port: config.port,
  database: config.database,
  user: config.user,
  password: config.password,
  waitForConnections: true,
  connectionLimit: config.connectionLimit
});
```

A pool keeps multiple database connections ready. This is better than opening a new connection for every request.

## Migration

The app creates its table at startup:

```js
CREATE TABLE IF NOT EXISTS items (...)
```

This is a simple migration. In larger apps, you would use a migration tool, but this is good for learning.

## Redis Connection

File: `api/src/cache.js`

```js
const client = createClient({
  url: redisUrl,
  database: Number(process.env.REDIS_DB || 0)
});
```

Redis is used as a cache, not the source of truth. MySQL is the source of truth.

## Fastify Routes

Routes are registered like this:

```js
app.get('/items', async () => {
  return items;
});
```

A route handler receives:

- `request`: incoming request data
- `reply`: response helper

Example:

```js
app.get('/items/:id', async (request, reply) => {
  ...
});
```

Route parameter:

```js
request.params.id
```

Request body:

```js
request.body
```

## Validation With JSON Schema

Fastify can validate request bodies before the handler runs:

```js
schema: {
  body: itemPayloadSchema(['name', 'sku', 'quantity', 'price'])
}
```

If the body is invalid, Fastify returns a `400` response automatically.

This protects your database from bad input.

## SQL Queries

The app uses parameterized queries:

```js
await pool.execute(
  'SELECT ... FROM items WHERE id = ?',
  [request.params.id]
);
```

The `?` placeholder prevents SQL injection because values are passed separately from the SQL string.

## Create Flow

```js
app.post('/items', async (request, reply) => {
  const { name, sku, quantity, price, location = null } = request.body;

  const [result] = await pool.execute(
    'INSERT INTO items (name, sku, quantity, price, location) VALUES (?, ?, ?, ?, ?)',
    [name, sku, quantity, price, location]
  );

  await clearItemsCache(cache);
  return reply.code(201).send({ id: result.insertId, name, sku, quantity, price, location });
});
```

Important ideas:

- Read values from `request.body`.
- Insert into MySQL.
- Clear Redis cache because data changed.
- Return `201 Created`.

## Update Flow

```js
const [result] = await pool.execute(
  'UPDATE items SET name = ?, sku = ?, quantity = ?, price = ?, location = ? WHERE id = ?',
  [name, sku, quantity, price, location, request.params.id]
);
```

After update, check:

```js
if (result.affectedRows === 0) {
  return reply.code(404).send({ message: 'Item not found' });
}
```

This means the API correctly handles updates for missing ids.

## Delete Flow

```js
const [result] = await pool.execute('DELETE FROM items WHERE id = ?', [request.params.id]);
```

If no row was deleted, return `404`.

If delete worked, clear cache and return `204`.

## Error Handling

Duplicate SKU:

```js
if (error.code === 'ER_DUP_ENTRY') {
  return reply.code(409).send({ message: 'SKU already exists' });
}
```

Unknown errors are thrown:

```js
throw error;
```

Fastify catches thrown errors and returns an error response.

## Graceful Shutdown

`server.js` listens for shutdown signals:

```js
process.on('SIGTERM', close);
process.on('SIGINT', close);
```

The close function:

```js
await app.close();
await cache.quit();
await pool.end();
```

This closes HTTP, Redis, and MySQL resources.

## Exercises

1. Add `GET /items/search?q=mouse`.
2. Add `PATCH /items/:id` for partial updates.
3. Add server-side pagination with `limit` and `offset`.
4. Add a `categories` table.
5. Add request logging with item ids.
6. Add automated tests for each route.
7. Move validation schemas into a separate file.
8. Add a service layer between routes and database queries.

## Suggested Refactor Path

Current simple structure:

```text
routes -> database/cache
```

Next structure:

```text
routes -> services -> repositories -> database/cache
```

Example:

```text
api/src
|-- server.js
|-- db.js
|-- cache.js
|-- routes
|   `-- items-routes.js
|-- services
|   `-- items-service.js
`-- repositories
    `-- items-repository.js
```

This teaches how larger Node APIs are organized.
