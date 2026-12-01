import { api } from '../scripts/api.js';
export const loadProducts = (query='') => api('/products' + (query ? '?q='+encodeURIComponent(query) : ''));
