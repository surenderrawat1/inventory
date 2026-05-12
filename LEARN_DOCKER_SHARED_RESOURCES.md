# Learn Docker And Shared Resources From This Project

This guide explains how Docker Compose, shared networks, MySQL, and Redis work in this app.

## Why Docker Is Used

Docker lets the project run without installing Node, Angular CLI, MySQL, or Redis directly on your machine.

This project uses containers for:

- Angular UI
- Fastify API

It connects to existing shared containers for:

- MySQL
- Redis

## Compose Services

`docker-compose.yml` defines two services:

```yaml
services:
  api:
    ...

  ui:
    ...
```

Each service becomes a container.

## API Service

```yaml
api:
  build:
    context: ./api
  container_name: inventory_api
  env_file:
    - ./api/.env
  ports:
    - "3000:3000"
  volumes:
    - ./api:/app
    - api_node_modules:/app/node_modules
  networks:
    - shared_network
```

Meaning:

- Build image from `api/Dockerfile`.
- Name the container `inventory_api`.
- Load environment variables from `api/.env`.
- Publish container port `3000` to host port `3000`.
- Mount local `api` source code into `/app`.
- Keep `node_modules` in a Docker volume.
- Join the external network `shared_network`.

## UI Service

```yaml
ui:
  build:
    context: ./ui
  container_name: inventory_ui
  ports:
    - "4200:4200"
  volumes:
    - ./ui:/app
    - ui_node_modules:/app/node_modules
  depends_on:
    - api
  networks:
    - shared_network
```

Meaning:

- Build image from `ui/Dockerfile`.
- Run Angular dev server.
- Publish container port `4200` to host port `4200`.
- Start after the API container is started.

`depends_on` does not mean the API is fully ready. It only controls startup order.

## External Network

```yaml
networks:
  shared_network:
    name: shared_network
    external: true
```

This means:

- Compose will not create the network.
- Compose will not delete the network.
- The network must already exist.
- This app joins that network.

Check it:

```bash
docker network inspect shared_network
```

## Container DNS

Containers on the same Docker network can find each other by name.

The API connects to:

```env
DB_HOST=shared_mysql
REDIS_HOST=shared_redis
```

These names work because all containers are attached to `shared_network`.

## Host Ports vs Container Ports

This line:

```yaml
ports:
  - "3000:3000"
```

Means:

```text
host port:container port
```

Your browser uses:

```text
http://localhost:3000
```

Inside Docker, another container would use:

```text
http://inventory_api:3000
```

## Volumes

Source code mount:

```yaml
- ./api:/app
```

This lets code changes on your machine appear inside the container.

Node modules volume:

```yaml
- api_node_modules:/app/node_modules
```

This keeps Linux container dependencies separate from your host machine.

## Dockerfile Flow

API Dockerfile:

```Dockerfile
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]
```

Steps:

1. Start from Node image.
2. Set working directory.
3. Copy package files.
4. Install dependencies.
5. Copy source code.
6. Expose port.
7. Start dev command.

The UI Dockerfile follows the same pattern.

## Common Commands

Start:

```bash
docker compose up -d --build
```

Stop:

```bash
docker compose down
```

Logs:

```bash
docker compose logs -f api
docker compose logs -f ui
```

Shell inside API:

```bash
docker compose exec api sh
```

Shell inside UI:

```bash
docker compose exec ui sh
```

List containers:

```bash
docker compose ps
```

## Debugging Shared MySQL

Check API env:

```bash
docker compose exec api env | grep DB_
```

Check network:

```bash
docker network inspect shared_network
```

Check logs:

```bash
docker compose logs -f api
```

Common problems:

- `shared_mysql` is not attached to `shared_network`.
- Wrong MySQL username or password.
- User cannot create the `inventory` database.
- MySQL container is not running.

## Debugging Shared Redis

Check API env:

```bash
docker compose exec api env | grep REDIS
```

Common problems:

- `shared_redis` is not attached to `shared_network`.
- Wrong Redis port.
- Redis requires a password but `REDIS_PASSWORD` is empty.
- Redis container is not running.

## Exercises

1. Add an API health check to `docker-compose.yml`.
2. Add a UI health check to `docker-compose.yml`.
3. Create a separate production Compose file.
4. Build the Angular app and serve it with Nginx.
5. Add local MySQL and Redis services as optional development resources.
6. Add `.env.example` files for safe sharing.
