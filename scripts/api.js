export async function api(path,body) {
  let response;
  try {
    response=await fetch('/api'+path,body===undefined ? {} : {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
    });
  } catch { throw new Error('The store is offline. Check your connection and try again.'); }
  let data;
  try { data=await response.json(); } catch { throw new Error('Start the store with npm start to use this page.'); }
  if(!response.ok) throw Object.assign(new Error(data.error || 'Request failed.'),{status:response.status});
  return data;
}
