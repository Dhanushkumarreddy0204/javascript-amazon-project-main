import { openStore } from './db.js';

const email = process.argv[2]?.trim().toLowerCase();
if (process.argv.length !== 3 || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Usage: npm run admin -- '<registered-email>'");
  console.error('Replace <registered-email> with the email you used to sign up in the storefront.');
  process.exitCode = 1;
} else {
  const store = await openStore();
  try {
    const [account] = await store.transaction(query =>
      query("UPDATE users SET role='admin' WHERE email=$1 RETURNING email", [email])
    );
    if (account) {
      console.log('Administrator access granted to ' + account.email + '. Refresh the storefront to see Admin.');
    } else {
      console.error('No registered account matches ' + JSON.stringify(email) + '.');
      console.error('Create an account on the storefront account page, then rerun this command with your signup email.');
      console.error('Use the same database settings as the running store if you set DATABASE_URL or STORE_FILE.');
      process.exitCode = 1;
    }
  } finally {
    await store.close();
  }
}
