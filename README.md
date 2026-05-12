# Inventory App

Inventory App is a small full-stack inventory system built with Angular, Node.js Fastify, MySQL, Redis, and Docker Compose.

The app has two project containers:

- `inventory_ui`: Angular development server on http://localhost:4200
- `inventory_api`: Fastify API on http://localhost:3000

The app uses shared infrastructure containers already attached to the external Docker network `shared_network`:

- `shared_mysql:3306`
- `shared_redis:6379`

Learning docs:

- [ARCHITECTURE.md](./ARCHITECTURE.md): complete system flow
- [LEARN_ANGULAR.md](./LEARN_ANGULAR.md): Angular concepts used in the UI
- [LEARN_NODE_FASTIFY.md](./LEARN_NODE_FASTIFY.md): Node and Fastify concepts used in the API
- [LEARN_DOCKER_SHARED_RESOURCES.md](./LEARN_DOCKER_SHARED_RESOURCES.md): Docker, Compose, shared MySQL, and Redis
- [IMPROVEMENT_ROADMAP.md](./IMPROVEMENT_ROADMAP.md): practical next features and refactors

## Project Structure

```text
.
|-- api
|   |-- .env
|   |-- Dockerfile
|   |-- package.json
|   `-- src
|       |-- cache.js
|       |-- db.js
|       |-- items-routes.js
|       `-- server.js
|-- ui
|   |-- Dockerfile
|   |-- angular.json
|   |-- package.json
|   `-- src
|       |-- index.html
|       |-- main.ts
|       `-- styles.css
|-- ARCHITECTURE.md
|-- docker-compose.yml
|-- IMPROVEMENT_ROADMAP.md
|-- LEARN_ANGULAR.md
|-- LEARN_DOCKER_SHARED_RESOURCES.md
|-- LEARN_NODE_FASTIFY.md
`-- README.md
```

## Requirements

- Docker
- Docker Compose
- Existing external Docker network named `shared_network`
- Running shared MySQL container reachable as `shared_mysql`
- Running shared Redis container reachable as `shared_redis`

Check the shared network:

```bash
docker network inspect shared_network
```

## Environment

API settings are loaded from `api/.env`.

```env
DB_HOST=shared_mysql
DB_PORT=3306
DB_DATABASE=inventory
DB_USERNAME=root
DB_PASSWORD=root
DB_CONNECTION_LIMIT=10

REDIS_HOST=shared_redis
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

CACHE_TTL_SECONDS=60
```

`docker-compose.yml` passes this file into the API container with `env_file`.

## Run The App

Start or rebuild everything:

```bash
docker compose up --build
```

Run in the background:

```bash
docker compose up -d --build
```

Open:

- UI: http://localhost:4200
- API health: http://localhost:3000/health
- Items API: http://localhost:3000/items

Stop the app:

```bash
docker compose down
```

This stops only the inventory UI and API containers. Shared MySQL and Redis continue running.

## What Happens On Startup

When the API starts:

1. `dotenv` loads `api/.env`.
2. Fastify is created.
3. The API connects to `shared_mysql`.
4. The API creates the `inventory` database if it does not exist.
5. The API creates the `items` table if it does not exist.
6. The API connects to `shared_redis`.
7. CORS is configured for the Angular UI.
8. Routes are registered.
9. The server listens on port `3000`.

## API Endpoints

### Health

```http
GET /health
```

Response:

```json
{
  "status": "ok",
  "mysql": true,
  "redis": true
}
```

### List Items

```http
GET /items
```

Returns all inventory items. This endpoint uses Redis cache.

### Get One Item

```http
GET /items/:id
```

Returns one item or `404` if it does not exist.

### Create Item

```http
POST /items
Content-Type: application/json
```

Payload:

```json
{
  "name": "Keyboard",
  "sku": "KB-001",
  "quantity": 12,
  "price": 49.99,
  "location": "Aisle 3"
}
```

### Update Item

```http
PUT /items/:id
Content-Type: application/json
```

Payload:

```json
{
  "name": "Keyboard Pro",
  "sku": "KB-001",
  "quantity": 15,
  "price": 59.99,
  "location": "Aisle 4"
}
```

### Delete Item

```http
DELETE /items/:id
```

Returns `204 No Content` when deletion succeeds.

## Quick API Tests

Health:

```bash
curl http://localhost:3000/health
```

Create:

```bash
curl -X POST http://localhost:3000/items \
  -H "Content-Type: application/json" \
  -d '{"name":"Mouse","sku":"MS-001","quantity":10,"price":19.99,"location":"Shelf A"}'
```

List:

```bash
curl http://localhost:3000/items
```

Update:

```bash
curl -X PUT http://localhost:3000/items/1 \
  -H "Content-Type: application/json" \
  -d '{"name":"Mouse Updated","sku":"MS-001","quantity":12,"price":21.99,"location":"Shelf B"}'
```

Delete:

```bash
curl -X DELETE http://localhost:3000/items/1
```

## Database Table

The API creates this table automatically:

```sql
CREATE TABLE IF NOT EXISTS items (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(160) NOT NULL,
  sku VARCHAR(80) NOT NULL,
  quantity INT NOT NULL DEFAULT 0,
  price DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  location VARCHAR(120) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY items_sku_unique (sku)
);
```

## Useful Docker Commands

View containers:

```bash
docker compose ps
```

View API logs:

```bash
docker compose logs -f api
```

View UI logs:

```bash
docker compose logs -f ui
```

Restart API:

```bash
docker compose restart api
```

Restart UI:

```bash
docker compose restart ui
```

Rebuild from scratch:

```bash
docker compose up -d --build
```

## Troubleshooting

If the UI is blank, hard refresh the browser and check UI logs:

```bash
docker compose logs -f ui
```

If update or delete does not work from the browser, check CORS in `api/src/server.js`. The API must allow `PUT`, `DELETE`, and `OPTIONS`.

If the API cannot connect to MySQL, confirm the shared container name and network:

```bash
docker network inspect shared_network
docker compose logs -f api
```

If the API says the database is missing, the configured MySQL user must have permission to create the `inventory` database.
