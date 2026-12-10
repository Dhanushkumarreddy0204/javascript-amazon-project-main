import { openStore } from '../backend/db.js';
import { createApp } from '../backend/server.js';

let appPromise;
const routeParam = '__store_route';

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/store') {
    const route = url.searchParams.getAll(routeParam).at(-1);
    if (route) url.pathname = '/api/' + route;
  }
  url.searchParams.delete(routeParam);
  req.url = url.pathname + url.search;

  try {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      console.error('Vercel deployment is missing DATABASE_URL.');
      return unavailable(res);
    }
    appPromise ??= openStore({
      url: connectionString,
      schema: process.env.STORE_SCHEMA || 'storefront',
      maxConnections: 2
    }).then(db => createApp(db, { apiOnly: true, secureCookies: true })).catch(error => {
      appPromise = undefined;
      throw error;
    });
    const app = await appPromise;
    app(req, res);
  } catch (error) {
    console.error('Vercel storefront initialization failed:', error.code || error.name);
    return unavailable(res);
  }
}

function unavailable(res) {
  res.writeHead(503, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify({ error: 'The storefront database is currently unavailable.' }));
}
