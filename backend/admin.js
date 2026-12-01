import { openStore } from './db.js';
const email=process.argv[2]?.trim().toLowerCase();
if(!email) throw new Error('Use npm run admin -- buyer@example.com after registering the account.');
const store=await openStore();
try {
  const rows=await store.transaction(q=>q("UPDATE users SET role='admin' WHERE email=$1 RETURNING email",[email]));
  if(!rows.length) throw new Error('Register this account in the storefront first.');
  console.log('Administrator access granted to '+rows[0].email);
} finally { await store.close(); }
