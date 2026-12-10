import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import catalog from './products.json' with { type: 'json' };

const schema = [
  'CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL, revision TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id), expires BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, category TEXT NOT NULL, price INTEGER NOT NULL CHECK(price >= 0), metadata TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS variants (sku TEXT PRIMARY KEY, product TEXT NOT NULL REFERENCES products(id), label TEXT NOT NULL, stock INTEGER NOT NULL CHECK(stock >= 0))',
  'CREATE TABLE IF NOT EXISTS cart (uid TEXT REFERENCES users(id), sku TEXT REFERENCES variants(sku), quantity INTEGER NOT NULL CHECK(quantity BETWEEN 1 AND 999), delivery TEXT NOT NULL, PRIMARY KEY(uid,sku))',
  'CREATE TABLE IF NOT EXISTS merges (uid TEXT REFERENCES users(id), token TEXT NOT NULL, PRIMARY KEY(uid,token))',
  'CREATE TABLE IF NOT EXISTS addresses (id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id), address TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id), revision TEXT NOT NULL, placed TEXT NOT NULL, status TEXT NOT NULL, receipt TEXT NOT NULL, UNIQUE(uid,revision))',
  'CREATE INDEX IF NOT EXISTS orders_by_user ON orders(uid,placed)',
  'CREATE TABLE IF NOT EXISTS wishlist (uid TEXT REFERENCES users(id), product TEXT REFERENCES products(id), PRIMARY KEY(uid,product))',
  'CREATE TABLE IF NOT EXISTS reviews (uid TEXT REFERENCES users(id), product TEXT REFERENCES products(id), stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5), body TEXT NOT NULL, PRIMARY KEY(uid,product))',
  'CREATE TABLE IF NOT EXISTS misses (term TEXT PRIMARY KEY, hits INTEGER NOT NULL)'
];

function classify(p) {
  const words = [p.name, ...p.keywords].join(' ').toLowerCase();
  if (/shoe|sneaker|sandal|ballet flat/.test(words)) return 'Footwear';
  if (/shirt|hoodie|pants|sweatshirt|shorts|apparel|jogger|beanie|sunglass|earrings|sun hat|beachwear/.test(words)) return 'Clothing & accessories';
  if (/cook|baking|kitchen|blender|kettle|coffee|mixing bowl|toaster|dinnerware/.test(words)) return 'Kitchen';
  return /basketball|sports/.test(words) ? 'Sports' : 'Home';
}

export async function openStore({
  url = process.env.DATABASE_URL,
  file = process.env.STORE_FILE || '.store/shop.sqlite',
  maxConnections,
  schema: schemaName = process.env.STORE_SCHEMA
} = {}) {
  let transaction, close;
  if (schemaName && !/^[a-z_][a-z0-9_]{0,62}$/.test(schemaName)) {
    throw new Error('STORE_SCHEMA must be a lowercase PostgreSQL schema name.');
  }
  if (url) {
    const { Pool } = await import('pg');
    const pool = new Pool({
      connectionString: url,
      max: maxConnections,
      connectionTimeoutMillis: 10_000,
      allowExitOnIdle: true
    });
    pool.on('error', error => {
      console.error('Idle PostgreSQL connection closed:', error.code || error.name);
    });
    close = () => pool.end();
    transaction = async work => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        if (schemaName) await client.query(`SET LOCAL search_path TO "${schemaName}"`);
        const result = await work(async (sql, args = []) => (await client.query(sql, args)).rows);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    };
  } else {
    const { DatabaseSync } = await import('node:sqlite');
    if (file !== ':memory:') mkdirSync(dirname(resolve(file)), { recursive: true });
    const db = new DatabaseSync(file);
    db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000');
    let tail = Promise.resolve();
    close = () => db.close();
    transaction = work => {
      const result = tail.then(async () => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const value = await work((sql, args = []) => {
            const params = [];
            const statement = sql.replace(/\$(\d+)/g, (_, i) => { params.push(args[Number(i)-1]); return '?'; });
            return db.prepare(statement).all(...params);
          });
          db.exec('COMMIT');
          return value;
        } catch (error) { db.exec('ROLLBACK'); throw error; }
      });
      tail = result.catch(() => {});
      return result;
    };
  }

  await transaction(async q => {
    if (url) {
      await q('SELECT pg_advisory_xact_lock(793421)');
      if (schemaName) await q(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);
    }
    for (const statement of schema) await q(statement);
    for (const p of catalog) {
      const category = classify(p);
      const [existing] = await q('SELECT description,metadata FROM products WHERE id=$1',[p.id]);
      if (existing && JSON.parse(existing.metadata).description) continue;
      if (existing) {
        const original = p.name + '. Shop this item in ' + category.toLowerCase() + '.';
        await q('UPDATE products SET description=$1,metadata=$2 WHERE id=$3',
          [existing.description===original ? p.description : existing.description,JSON.stringify(p),p.id]);
      } else {
        await q('INSERT INTO products(id,name,description,category,price,metadata) VALUES($1,$2,$3,$4,$5,$6)',
          [p.id,p.name,p.description,category,p.priceCents,JSON.stringify(p)]);
      }
      const labels = category === 'Footwear' ? ['US 7','US 8','US 9','US 10'] :
        /shirt|hoodie|pants|sweatshirt|shorts|jogger|beachwear/i.test(p.name) ? ['M','S','L','XL'] : ['Standard'];
      for (const [f,finish] of (p.finishes || [{label:''}]).entries()) {
        for (const [i,size] of labels.entries()) {
          const sku = p.id + (f ? '-f'+f : '') + (i ? '-'+i : '');
          const label = [finish.label, size==='Standard' && finish.label ? '' : size].filter(Boolean).join(' / ');
          await q('INSERT INTO variants(sku,product,label,stock) VALUES($1,$2,$3,$4) ON CONFLICT(sku) DO UPDATE SET label=excluded.label',
            [sku,p.id,label,12]);
        }
      }
    }
  }).catch(async error => {
    await close();
    throw error;
  });
  return { transaction, close };
}

export async function touchCart(q, uid) {
  await q('UPDATE users SET revision=$1 WHERE id=$2',[randomUUID(),uid]);
}

export async function lockUser(q, uid) {
  const [user] = await q('UPDATE users SET revision=revision WHERE id=$1 RETURNING id,email,name,role,revision',[uid]);
  return user;
}
