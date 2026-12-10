import { fileURLToPath } from 'node:url';
import { cp } from 'node:fs/promises';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const path = relative => fileURLToPath(new URL(relative, import.meta.url));

export default defineConfig({
  root: path('./frontend/'),
  plugins: [
    react(),
    {
      name: 'copy-product-images',
      apply: 'build',
      async closeBundle() {
        await cp(path('./images/'), path('./dist/images/'), { recursive: true });
      }
    }
  ],
  build: { outDir: path('./dist/'), emptyOutDir: true },
  server: {
    fs: { allow: [path('./frontend/'), path('./data/deliveryOptions.js'), path('./styles/store.css'), path('./node_modules/')] }
  }
});
