# Improvement Roadmap

This file gives practical next steps to improve the Inventory App while learning Angular, Node, Fastify, MySQL, Redis, and Docker.

## Level 1: Small UI Improvements

### Add Delete Confirmation

Goal:

Prevent accidental deletes.

Suggested implementation:

```ts
if (!confirm(`Delete ${item.name}?`)) {
  return;
}
```

Where:

- `ui/src/main.ts`
- inside `deleteItem(item)`

What you learn:

- User interaction flow
- Defensive UI behavior

### Add Form Validation Messages

Goal:

Show helpful messages when required fields are missing.

Example:

```html
@if (form.controls.name.invalid && form.controls.name.touched) {
  <small>Name is required.</small>
}
```

What you learn:

- Angular reactive form control state
- Template conditions

### Add Search

Goal:

Filter the table by name or SKU.

Approach:

1. Add a `searchTerm` signal.
2. Add a computed `filteredItems`.
3. Change the table loop to use `filteredItems()`.

What you learn:

- Signals
- Computed values
- UI-only filtering

## Level 2: Better Angular Structure

### Create An Inventory Service

Goal:

Move HTTP logic out of the component.

Create:

```text
ui/src/app/inventory.service.ts
```

Service methods:

```ts
getItems()
createItem(payload)
updateItem(id, payload)
deleteItem(id)
```

What you learn:

- Angular services
- Dependency injection
- Cleaner components

### Split Components

Goal:

Avoid one large `main.ts`.

Suggested components:

```text
item-form.component.ts
item-table.component.ts
summary-bar.component.ts
```

What you learn:

- Inputs and outputs
- Component boundaries
- Reusable UI

## Level 3: API Improvements

### Add Pagination

Goal:

Do not return every item when the table grows.

API example:

```http
GET /items?limit=20&offset=0
```

SQL:

```sql
SELECT ... FROM items
ORDER BY updated_at DESC, id DESC
LIMIT ? OFFSET ?
```

What you learn:

- Query parameters
- SQL pagination
- UI pagination controls

### Add Search To API

Goal:

Search in MySQL instead of only the browser.

API example:

```http
GET /items?search=mouse
```

SQL idea:

```sql
WHERE name LIKE ? OR sku LIKE ?
```

What you learn:

- Safe SQL parameters
- Backend filtering
- Query string handling

### Add Partial Update

Goal:

Allow updating only one or two fields.

API:

```http
PATCH /items/:id
```

What you learn:

- Difference between `PUT` and `PATCH`
- Dynamic update queries
- Optional schema fields

## Level 4: Database Improvements

### Add Categories

Goal:

Items can belong to categories.

Tables:

```sql
categories (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE
)
```

Add to `items`:

```sql
category_id INT UNSIGNED NULL
```

What you learn:

- Table relationships
- Foreign keys
- Joins

### Add Stock Movements

Goal:

Track why quantity changes.

Example table:

```sql
stock_movements (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  item_id INT UNSIGNED NOT NULL,
  change_amount INT NOT NULL,
  reason VARCHAR(160) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)
```

What you learn:

- Audit history
- Transactions
- More realistic inventory systems

## Level 5: Redis Improvements

### Cache Individual Items

Current cache:

```text
inventory:items
```

Add:

```text
inventory:item:{id}
```

What you learn:

- Cache key design
- Cache invalidation
- Read optimization

### Add Cache Debug Logging

Goal:

Know when data comes from Redis or MySQL.

Example:

```js
app.log.info('items cache hit');
app.log.info('items cache miss');
```

What you learn:

- Observability
- Debugging cache behavior

## Level 6: Testing

### Backend Route Tests

Use a test runner such as Node's built-in test runner or Vitest.

Test cases:

- `GET /health` returns ok.
- `POST /items` creates an item.
- Duplicate SKU returns `409`.
- `PUT /items/:id` updates an item.
- `DELETE /items/:id` deletes an item.

What you learn:

- API testing
- Test database setup
- Confidence before refactors

### Frontend Tests

Test cases:

- Form starts empty.
- Create button is disabled when form is invalid.
- Items render in the table.
- Edit fills the form.

What you learn:

- Component testing
- UI behavior testing

## Level 7: Production Readiness

### Production UI Build

Current UI uses Angular dev server. For production, build static files:

```bash
ng build
```

Serve them with Nginx or another static server.

What you learn:

- Difference between dev server and production build
- Static asset hosting

### API Production Mode

For production:

- Use `npm start` instead of `npm run dev`.
- Do not use `node --watch`.
- Use stronger secrets.
- Do not commit real passwords.
- Configure logs and health checks.

### Docker Health Checks

Add health checks for:

- API
- UI

What you learn:

- Container readiness
- Better Compose orchestration

## Recommended Learning Order

1. Read `README.md`.
2. Read `ARCHITECTURE.md`.
3. Read `LEARN_ANGULAR.md`.
4. Read `LEARN_NODE_FASTIFY.md`.
5. Pick one Level 1 improvement from this file.
6. Implement it.
7. Test it manually.
8. Update the docs with what changed.

That loop is how real projects grow: small change, test, document, repeat.
