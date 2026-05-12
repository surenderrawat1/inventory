# Architecture

This document explains how the Inventory App works from Docker startup to browser actions, API routes, MySQL persistence, and Redis caching.

## High-Level Design

```text
Browser
  |
  | http://localhost:4200
  v
Angular UI container
  |
  | HTTP calls to http://localhost:3000
  v
Fastify API container
  |
  | SQL over Docker network
  v
shared_mysql container

Fastify API container
  |
  | Redis commands over Docker network
  v
shared_redis container
```

The UI and API are owned by this project. MySQL and Redis are shared resources already available on `shared_network`.

## Containers

### UI Container

Service name: `ui`

Container name: `inventory_ui`

Purpose:

- Runs Angular development server.
- Serves the browser app on port `4200`.
- Reads and displays inventory data from the API.
- Sends create, update, and delete requests to the API.

Important files:

- `ui/Dockerfile`
- `ui/package.json`
- `ui/angular.json`
- `ui/src/main.ts`
- `ui/src/styles.css`

### API Container

Service name: `api`

Container name: `inventory_api`

Purpose:

- Runs Fastify on port `3000`.
- Loads environment variables from `api/.env`.
- Connects to shared MySQL.
- Connects to shared Redis.
- Exposes inventory CRUD endpoints.
- Handles CORS for browser requests from Angular.

Important files:

- `api/Dockerfile`
- `api/package.json`
- `api/.env`
- `api/src/server.js`
- `api/src/db.js`
- `api/src/cache.js`
- `api/src/items-routes.js`

### Shared MySQL

Container name expected by the API: `shared_mysql`

Purpose:

- Stores inventory data permanently.
- Provides the `inventory` database.
- Stores the `items` table.

The API creates the database and table on startup when the configured user has permission.

### Shared Redis

Container name expected by the API: `shared_redis`

Purpose:

- Caches the result of `GET /items`.
- Reduces repeated reads from MySQL.
- Cache is cleared when an item is created, updated, or deleted.

## Docker Network

The Compose file uses an external network:

```yaml
networks:
  shared_network:
    name: shared_network
    external: true
```

Because the network is external, this project does not create or delete it. It only attaches `inventory_api` and `inventory_ui` to the existing network.

Inside Docker, containers talk to each other by container or service name:

- API to MySQL: `shared_mysql:3306`
- API to Redis: `shared_redis:6379`

From your browser, you use published localhost ports:

- UI: `http://localhost:4200`
- API: `http://localhost:3000`

## API Startup Flow

File: `api/src/server.js`

Startup steps:

1. `import 'dotenv/config'` loads `api/.env`.
2. Fastify app is created with logging enabled.
3. `ensureDatabase()` connects to MySQL without selecting a database.
4. `ensureDatabase()` runs `CREATE DATABASE IF NOT EXISTS inventory`.
5. `createPool()` creates a MySQL connection pool using the selected database.
6. `createCache()` connects to Redis.
7. CORS is registered.
8. `GET /health` is registered.
9. `migrate(pool)` creates the `items` table if needed.
10. `registerItemRoutes(app, { pool, cache })` registers CRUD routes.
11. Fastify listens on `0.0.0.0:3000`.

## Environment Flow

The API gets configuration from `api/.env`.

Database variables:

```env
DB_HOST=shared_mysql
DB_PORT=3306
DB_DATABASE=inventory
DB_USERNAME=root
DB_PASSWORD=root
DB_CONNECTION_LIMIT=10
```

Redis variables:

```env
REDIS_HOST=shared_redis
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0
CACHE_TTL_SECONDS=60
```

`docker-compose.yml` injects this file into the API container:

```yaml
env_file:
  - ./api/.env
```

`api/src/db.js` reads the `DB_*` variables. It also keeps fallback support for `MYSQL_*` names.

`api/src/cache.js` reads the `REDIS_*` variables. It also supports `REDIS_URL` if you want to provide a full Redis connection URL instead.

## Database Layer

File: `api/src/db.js`

Responsibilities:

- Build database config from environment variables.
- Create the database if it does not exist.
- Create a MySQL connection pool.
- Run table migration.

The app uses `mysql2/promise`, so database calls use `await`.

The `items` table has these fields:

| Field | Type | Purpose |
| --- | --- | --- |
| `id` | `INT UNSIGNED AUTO_INCREMENT` | Primary key |
| `name` | `VARCHAR(160)` | Item name |
| `sku` | `VARCHAR(80)` | Unique stock keeping unit |
| `quantity` | `INT` | Stock count |
| `price` | `DECIMAL(10,2)` | Item price |
| `location` | `VARCHAR(120)` | Storage location |
| `created_at` | `TIMESTAMP` | Creation time |
| `updated_at` | `TIMESTAMP` | Last update time |

`sku` is unique. If two items use the same SKU, MySQL returns `ER_DUP_ENTRY`, and the API returns `409 Conflict`.

## Cache Layer

File: `api/src/cache.js`

Redis cache key:

```text
inventory:items
```

Cache behavior:

- `GET /items` checks Redis first.
- If Redis has `inventory:items`, the API returns cached JSON.
- If Redis does not have the key, the API reads from MySQL.
- After reading from MySQL, the API stores the result in Redis.
- The cache expires after `CACHE_TTL_SECONDS`.
- `POST /items`, `PUT /items/:id`, and `DELETE /items/:id` clear the cache.

This pattern is called cache-aside.

## API Route Flow

File: `api/src/items-routes.js`

### `GET /items`

```text
Request
  -> Check Redis key inventory:items
  -> If cache exists, return cached items
  -> If cache misses, query MySQL
  -> Normalize price from string to number
  -> Save result to Redis
  -> Return items
```

### `GET /items/:id`

```text
Request
  -> Query MySQL by id
  -> If no row, return 404
  -> Normalize price
  -> Return item
```

### `POST /items`

```text
Request
  -> Validate body with Fastify schema
  -> Insert row into MySQL
  -> If SKU already exists, return 409
  -> Clear Redis item list cache
  -> Return new item with 201
```

### `PUT /items/:id`

```text
Request
  -> Validate body with Fastify schema
  -> Update row in MySQL
  -> If id does not exist, return 404
  -> If SKU already exists, return 409
  -> Clear Redis item list cache
  -> Return updated item
```

### `DELETE /items/:id`

```text
Request
  -> Delete row from MySQL
  -> If id does not exist, return 404
  -> Clear Redis item list cache
  -> Return 204 No Content
```

## CORS Flow

The browser UI runs on:

```text
http://localhost:4200
```

The API runs on:

```text
http://localhost:3000
```

Because the ports are different, the browser treats them as different origins. Fastify must allow cross-origin requests.

CORS is configured in `api/src/server.js`:

```js
await app.register(cors, {
  origin: process.env.CORS_ORIGIN || true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type']
});
```

Why `OPTIONS` matters:

- Browser sends `OPTIONS /items/:id` before `PUT` and `DELETE`.
- This is called a preflight request.
- If the API does not allow `PUT` or `DELETE`, the browser blocks the real request.

## Frontend Flow

File: `ui/src/main.ts`

The Angular app is a standalone component bootstrapped with:

```ts
bootstrapApplication(AppComponent, {
  providers: [provideHttpClient()]
});
```

Main UI state:

| Signal | Purpose |
| --- | --- |
| `items` | Current inventory list |
| `loading` | Whether list is loading |
| `saving` | Whether create/update is in progress |
| `error` | Current error message |
| `editingId` | Current item being edited |

Computed values:

| Computed signal | Purpose |
| --- | --- |
| `totalItems` | Number of items |
| `totalUnits` | Sum of all quantities |
| `totalValue` | Sum of `quantity * price` |

### Page Load

```text
AppComponent constructor
  -> loadItems()
  -> HTTP GET http://localhost:3000/items
  -> items signal updated
  -> table renders
```

### Create Item

```text
User fills form
  -> Click Create item
  -> saveItem()
  -> POST /items
  -> resetForm()
  -> loadItems()
  -> table refreshes
```

### Edit Item

```text
User clicks Edit
  -> editItem(item)
  -> editingId is set
  -> form is populated
  -> button text changes to Update item
```

### Update Item

```text
User edits form
  -> Click Update item
  -> saveItem()
  -> PUT /items/:id
  -> resetForm()
  -> loadItems()
  -> table refreshes
```

### Delete Item

```text
User clicks Delete
  -> deleteItem(item)
  -> DELETE /items/:id
  -> loadItems()
  -> table refreshes
```

## Validation

The API validates request bodies with Fastify JSON schema.

Required fields for create and update:

- `name`
- `sku`
- `quantity`
- `price`

Rules:

- `name`: string, 1 to 160 characters
- `sku`: string, 1 to 80 characters
- `quantity`: integer, minimum `0`
- `price`: number, minimum `0`
- `location`: optional string, maximum 120 characters

The Angular form has matching client-side validators.

## Error Handling

Common API responses:

| Case | Status | Response |
| --- | --- | --- |
| Item not found | `404` | `{ "message": "Item not found" }` |
| Duplicate SKU | `409` | `{ "message": "SKU already exists" }` |
| Invalid request body | `400` | Fastify validation error |
| Successful delete | `204` | No body |

The UI stores user-facing errors in the `error` signal and renders them above the form submit button.

## Development Notes

### Why `0.0.0.0` Is Used

Inside Docker, a server must bind to `0.0.0.0` if it should be reachable from outside the container.

The API listens on:

```js
await app.listen({ port, host: '0.0.0.0' });
```

Angular runs with:

```bash
ng serve --host 0.0.0.0 --port 4200 --poll 2000
```

### Why Named Volumes Are Used For `node_modules`

Compose mounts source code into each container:

```yaml
volumes:
  - ./api:/app
  - api_node_modules:/app/node_modules
```

This gives live source editing while keeping container-installed dependencies separate from the host filesystem.

### Why Redis Cache Is Cleared On Writes

If an item is created, updated, or deleted, the cached list may be stale. Clearing `inventory:items` forces the next `GET /items` to reload fresh data from MySQL.

## End-To-End Request Example

Example: user updates an item.

```text
1. User clicks Edit in Angular table.
2. Angular copies item values into the reactive form.
3. User changes quantity and clicks Update item.
4. Angular sends PUT http://localhost:3000/items/:id.
5. Browser sends OPTIONS preflight first because PUT is cross-origin.
6. Fastify CORS allows PUT.
7. Browser sends the real PUT request.
8. Fastify validates the JSON body.
9. API runs UPDATE items SET ... WHERE id = ?.
10. API clears Redis key inventory:items.
11. API returns updated item JSON.
12. Angular resets the form.
13. Angular calls GET /items.
14. API reads fresh data from MySQL because cache was cleared.
15. Angular updates the table.
```

## Troubleshooting Flow

### UI does not load

Check:

```bash
docker compose ps
docker compose logs -f ui
curl -I http://localhost:4200
```

If HTML loads but the screen is blank, hard refresh the browser.

### API does not respond

Check:

```bash
docker compose ps
docker compose logs -f api
curl http://localhost:3000/health
```

### MySQL connection fails

Check:

```bash
docker network inspect shared_network
docker compose logs -f api
```

Confirm:

- `shared_mysql` is attached to `shared_network`.
- `DB_HOST=shared_mysql`.
- `DB_PORT=3306`.
- Username and password are correct.
- User can create/use the `inventory` database.

### Redis connection fails

Check:

```bash
docker network inspect shared_network
docker compose logs -f api
```

Confirm:

- `shared_redis` is attached to `shared_network`.
- `REDIS_HOST=shared_redis`.
- `REDIS_PORT=6379`.
- Redis password setting matches the shared Redis container.

### Update or delete does not work from browser

Check CORS preflight:

```bash
curl -i -X OPTIONS http://localhost:3000/items/1 \
  -H "Origin: http://localhost:4200" \
  -H "Access-Control-Request-Method: DELETE"
```

Expected header:

```text
access-control-allow-methods: GET, POST, PUT, DELETE, OPTIONS
```
