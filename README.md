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
3. Keep the repository root as the base directory. The settings in `netlify.toml` use `npm run build:netlify` as the build command, `dist` as the publish directory, and `netlify/functions` as the functions directory.
4. Add `DATABASE_URL` in Netlify’s environment variable settings. If your plan lets you choose scopes, include **Functions**. Deploy or redeploy after saving the value.
5. Open `/api/products` on the deployed domain and check that it returns the catalog as JSON. Then open the storefront, create a test account, and place a demo order to verify sign-in and checkout.

The production deployment serves the React build and product images from Netlify. Requests under `/api/` go to the Express function on the same origin. To grant admin rights, register the account on the deployed site, then run the admin command below in a local terminal with `DATABASE_URL` set to the same hosted database. The password and connection URL belong in environment variables.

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
