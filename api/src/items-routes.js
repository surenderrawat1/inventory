import { clearItemsCache, getCachedItems, setCachedItems } from './cache.js';

function normalizeItem(row) {
  return {
    ...row,
    price: Number(row.price)
  };
}

function itemPayloadSchema(required) {
  return {
    type: 'object',
    required,
    additionalProperties: false,
    properties: {
      name: { type: 'string', minLength: 1, maxLength: 160 },
      sku: { type: 'string', minLength: 1, maxLength: 80 },
      quantity: { type: 'integer', minimum: 0 },
      price: { type: 'number', minimum: 0 },
      location: { type: 'string', maxLength: 120 }
    }
  };
}

export async function registerItemRoutes(app, { pool, cache }) {
  app.get('/items', async () => {
    const cached = await getCachedItems(cache);
    if (cached) {
      return cached;
    }

    const [rows] = await pool.execute(`
      SELECT id, name, sku, quantity, price, location, created_at, updated_at
      FROM items
      ORDER BY updated_at DESC, id DESC
    `);
    const items = rows.map(normalizeItem);
    await setCachedItems(cache, items);
    return items;
  });

  app.get('/items/:id', async (request, reply) => {
    const [rows] = await pool.execute(
      'SELECT id, name, sku, quantity, price, location, created_at, updated_at FROM items WHERE id = ?',
      [request.params.id]
    );

    if (rows.length === 0) {
      return reply.code(404).send({ message: 'Item not found' });
    }

    return normalizeItem(rows[0]);
  });

  app.post('/items', {
    schema: {
      body: itemPayloadSchema(['name', 'sku', 'quantity', 'price'])
    }
  }, async (request, reply) => {
    const { name, sku, quantity, price, location = null } = request.body;

    try {
      const [result] = await pool.execute(
        'INSERT INTO items (name, sku, quantity, price, location) VALUES (?, ?, ?, ?, ?)',
        [name, sku, quantity, price, location]
      );
      await clearItemsCache(cache);
      return reply.code(201).send({ id: result.insertId, name, sku, quantity, price, location });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return reply.code(409).send({ message: 'SKU already exists' });
      }
      throw error;
    }
  });

  app.put('/items/:id', {
    schema: {
      body: itemPayloadSchema(['name', 'sku', 'quantity', 'price'])
    }
  }, async (request, reply) => {
    const { name, sku, quantity, price, location = null } = request.body;

    try {
      const [result] = await pool.execute(
        'UPDATE items SET name = ?, sku = ?, quantity = ?, price = ?, location = ? WHERE id = ?',
        [name, sku, quantity, price, location, request.params.id]
      );

      if (result.affectedRows === 0) {
        return reply.code(404).send({ message: 'Item not found' });
      }

      await clearItemsCache(cache);
      return { id: Number(request.params.id), name, sku, quantity, price, location };
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return reply.code(409).send({ message: 'SKU already exists' });
      }
      throw error;
    }
  });

  app.delete('/items/:id', async (request, reply) => {
    const [result] = await pool.execute('DELETE FROM items WHERE id = ?', [request.params.id]);

    if (result.affectedRows === 0) {
      return reply.code(404).send({ message: 'Item not found' });
    }

    await clearItemsCache(cache);
    return reply.code(204).send();
  });
}
