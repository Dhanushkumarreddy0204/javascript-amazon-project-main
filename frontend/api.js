export async function api(path, body) {
  let response;
  try {
    response = await fetch('/api' + path, body === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error('The store is offline. Check your connection and try again.');
  }
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('The store returned an unexpected response. Try again.');
  }
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401 && path !== '/login') window.dispatchEvent(new Event('store-session-expired'));
    throw Object.assign(new Error(data.error || 'Request failed.'), { status: response.status });
  }
  return data;
}

export function loadProducts(query = '') {
  return api('/products' + (query ? '?q=' + encodeURIComponent(query) : ''));
}
