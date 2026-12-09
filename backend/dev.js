import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createVite } from 'vite';
import { openStore } from './db.js';
import { createApp } from './server.js';

const server = createServer();
const db = await openStore();
const vite = await createVite({
  appType: 'custom',
  server: { middlewareMode: true, hmr: { server } }
});
const render = async (req, res, next) => {
  try {
    const html = await readFile(new URL('../frontend/index.html', import.meta.url), 'utf8');
    res.type('html').send(await vite.transformIndexHtml('/index.html', html, req.originalUrl));
  } catch (error) {
    vite.ssrFixStacktrace(error);
    next(error);
  }
};
server.on('request', createApp(db, { middleware: vite.middlewares, render }));
const port = Number(process.env.PORT || 3000);
server.listen(port, '127.0.0.1', () => console.log('Store development server running on http://localhost:' + port));
