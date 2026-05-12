import mysql from 'mysql2/promise';

function getDbConfig() {
  return {
    host: process.env.DB_HOST || process.env.MYSQL_HOST || 'localhost',
    port: Number(process.env.DB_PORT || process.env.MYSQL_PORT || 3306),
    database: process.env.DB_DATABASE || process.env.MYSQL_DATABASE || 'inventory',
    user: process.env.DB_USERNAME || process.env.MYSQL_USER || 'inventory',
    password: process.env.DB_PASSWORD || process.env.MYSQL_PASSWORD || 'inventorypass',
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10)
  };
}

export async function ensureDatabase() {
  const config = getDbConfig();
  const connection = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password
  });

  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${config.database}\``);
  await connection.end();
}

export function createPool() {
  const config = getDbConfig();

  return mysql.createPool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    waitForConnections: true,
    connectionLimit: config.connectionLimit,
    namedPlaceholders: true
  });
}

export async function migrate(pool) {
  await pool.execute(`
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
    )
  `);
}
