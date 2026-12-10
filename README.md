# Amazon Store

A full-stack shopping demo with a React and Vite frontend written in JavaScript and JSX, an Express API, and a relational database. The first startup seeds 42 products from the original catalog and creates inventory for each size or standard option. All payments are simulated.

## Start locally

Use Node.js 22.13 or newer. In the project folder, run:

```powershell
npm install
npm run dev
```

Development mode serves React and Express together. Vite updates the frontend as you edit it. Restart the development server after editing backend code. Existing links such as `/checkout.html` and `/admin.html` open the corresponding React routes.

Open [the store](http://localhost:3000). The default database is `.store/shop.sqlite`. Accounts, addresses, stock, order history, reviews, wishlists and analytics persist across server restarts. Keep this database on persistent storage. Set `PORT` to change the listening port.

To serve a production build from Express, run:

```powershell
npm run build
npm start
```

### Deploy with the existing SQLite data

Run the production build on a Node.js web service with a persistent disk. Use Node.js 22.13 or newer, `npm run build` as the build command, and `npm start` as the start command. Set `STORE_FILE` to the SQLite file on the mounted disk and leave `DATABASE_URL` unset. Use `NODE_ENV=production` behind the host's HTTPS endpoint so session cookies are marked secure.

To carry over existing records, stop the local store or make a SQLite backup before copying the database to the persistent disk. Use a single running app instance with this disk. Verify `/api/me` and `/api/products` on the deployed domain, then check sign-in and checkout with a test account. The Netlify and Vercel function configurations below require a hosted PostgreSQL database for persistent store data.

### Admin inventory CSV

Open **Admin → Inventory → Import or export CSV**. Export the current inventory and edit only the `stock` column for the variants you want to update. Keep each `sku` and `previous_stock` value from the export. Imports accept up to 500 rows and 32 KB. A stale stock value on a changed row rejects the entire batch. Export again before retrying.

### Release checks

GitHub Actions runs **Store browser and API tests** on pull requests, pushes to `main`, and version tags. Configure your deployment provider to require this check before production promotion, or make a deployment workflow call `.github/workflows/store-checks.yml` and depend on its success. The browser suite uses an isolated SQLite database.

For providers that report successful GitHub deployments with an environment URL, **Deployed storefront smoke test** checks the public pages, catalog API, and admin access restrictions. For other providers, run **Store checks** manually with the deployed URL, or run `node scripts/check-deployment.js https://your-store.example`.

To run the release checks locally, run `npx playwright-core install chromium`, then `npm test` and `npm run test:browser`. Use `CHROMIUM_PATH` to use an existing Chromium or Chrome executable.

### PostgreSQL

Create an empty PostgreSQL database owned by the store's database user. Set the connection URL in the same terminal before starting the server. For example, in PowerShell:

```powershell
$env:DATABASE_URL = 'postgresql://store_user:YOUR_PASSWORD@localhost:5432/amazon_store'
npm run dev
```

The server creates the same tables and seeds missing catalog entries. SQLite and PostgreSQL are separate stores. With a hosted database, use the provider's connection and TLS settings. Use HTTPS with `NODE_ENV=production` for secure session cookies.

## Deploy to Netlify

1. Create a hosted PostgreSQL database. On Neon, open **Connect**, enable **Connection pooling**, and copy the connection string with its TLS parameters. The deployed store seeds its catalog in PostgreSQL. Local SQLite accounts and orders stay in your local database.
2. Include the React migration and Netlify files on the GitHub branch you plan to deploy. In Netlify, choose **Import from Git** and select `javascript-amazon-project-main`.
3. Keep the repository root as the base directory. The settings in `netlify.toml` use `npm run build` as the build command, `dist` as the publish directory, and `netlify/functions` as the functions directory.
4. Add `DATABASE_URL` in Netlify’s environment variable settings. If your plan lets you choose scopes, include **Functions**. Deploy or redeploy after saving the value.
5. Open `/api/products` on the deployed domain and check that it returns the catalog as JSON. Then open the storefront, create a test account, and place a demo order to verify sign-in and checkout.

The production deployment serves the React build and product images from Netlify. Requests under `/api/` go to the Express function on the same origin. To grant admin rights, register the account on the deployed site, then run the admin command below in a local terminal with `DATABASE_URL` set to the same hosted database. The password and connection URL belong in environment variables.

## Deploy to Vercel with Supabase

1. In Supabase, open **Connect** and copy the **Transaction pooler** connection URI, which uses port `6543`. Replace the password placeholder with the database password, URL-encoding special characters as needed. Use `sslmode=require` in the URI.
2. In the Vercel project, set **Root Directory** to the repository root. The root `vercel.json` selects Vite, runs `npm run build`, serves `dist`, and routes `/api/` requests to the Express function. Use Node.js 22 or newer.
3. In Vercel **Settings → Environment Variables**, set `DATABASE_URL` to the Supabase URI for Production, and for Preview if you want to test that environment. Deploy the updated Git commit after saving the setting.
4. Open `/images/amazon-logo-white.png`, `/api/me`, and `/api/products` on the deployed site. In a signed-out browser `/api/me` should return `{"user":null}`. The first successful API request initializes the database and seeds the 42 products.

Vercel uses the `storefront` PostgreSQL schema by default. Keep this schema out of Supabase's Data API exposed schemas. The Express API handles existing signup and login flows. Local SQLite data stays local. To grant admin access, register on the deployed site and then run `npm run admin -- '<registered-email>'` with the same `DATABASE_URL` and `STORE_SCHEMA=storefront` in your local terminal. Use the same custom schema if you set `STORE_SCHEMA` in Vercel.

## Try the buyer and admin flow

1. Browse as a guest. Search by name or keyword, filter and sort the catalog, and select a size on the product page.
2. Add an item, open checkout, and register or sign in. The guest cart merges once. Signed-in carts and addresses follow the account across devices accessing the same server.
3. Save a delivery address, choose shipping and review the total. Place a demo order. Stock is checked and reduced within the order transaction. Retrying the same cart revision returns the original receipt.
4. Open the store's [account page](http://localhost:3000/account.html) and create a separate account for the administrator. In a second terminal with the same database configuration, replace `<registered-email>` with the exact email you used to sign up and run:

   ```powershell
   npm run admin -- '<registered-email>'
   ```

5. Open an independent browser profile for the administrator. Sign in and open **Admin**. Edit products and stock under **Inventory**. Under **Fulfillment**, advance an order through Confirmed, Packed, Shipped and Delivered. Tracking updates when opened and refreshes every 15 seconds while visible.
6. Buyers may cancel before shipment, review products after delivery, or request a return. Administrators receive or decline returns. Cancellation and received returns restore inventory once.
7. **Insights** shows net merchandise ordered, best sellers, variants with five units or fewer, and unmatched search terms.

The signed-out guest cart stays in tab session storage. Demo receipts from the earlier version appear under **Previous demo receipts on this device** when opened at the same browser origin. To retain a guest cart or view archived receipts from the former port 8000, launch this server at that port using `$env:PORT = '8000'` and the same hostname.

## Verification

Run `npm test` to build the React storefront and exercise the HTTP API with a fresh in-memory SQLite database. The suite covers cross-session carts, retry-safe checkout, competing orders for the last unit, permissions, fulfillment, returns, stock restoration and insights. To run the same suite on PostgreSQL, set `TEST_DATABASE_URL` to a **fresh, dedicated test database**. The suite creates test accounts, orders and stock there.
