import serverless from 'serverless-http';
import { openStore } from '../../backend/db.js';
import { createApp } from '../../backend/server.js';

let appHandler;
const functionPath = '/.netlify/functions/api';
const dbUnavailable = () => ({
  statusCode: 503,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify({ error: 'The storefront database is currently unavailable.' })
});

export async function handler(event, context) {
  const url = process.env.DATABASE_URL;
  if (!url) return dbUnavailable();
  appHandler ??= openStore({ url, maxConnections: 2 })
    .then(store => serverless(createApp(store, { apiOnly: true, secureCookies: true })))
    .catch(error => {
      appHandler = undefined;
      throw error;
    });

  let respond;
  try {
    respond = await appHandler;
  } catch (error) {
    console.error('Store database initialization failed:', error.code || error.name);
    return dbUnavailable();
  }

  // Lambda events can carry the public API path or the internal function path.
  const path = event.requestPath || event.path;
  if (path === functionPath || path?.startsWith(functionPath + '/')) {
    event = { ...event, requestPath: '/api' + path.slice(functionPath.length) };
  }
  return respond(event, context);
}
