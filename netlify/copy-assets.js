import { cp } from 'node:fs/promises';

await cp(new URL('../images/', import.meta.url), new URL('../dist/images/', import.meta.url), { recursive: true });
