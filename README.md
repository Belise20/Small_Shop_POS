# Cornerstone Shop POS

A role-aware point-of-sale and inventory application. The Next.js client handles the storefront, sign-in, and checkout UI; Django owns the data and all business rules; Supabase provides PostgreSQL and Auth.

## What is included

- Supabase Auth email sign-up, sign-in, and password reset.
- Verified Supabase access tokens on Django API requests. Cashier/owner roles come only from signed `app_metadata`, never from browser-submitted role or username fields.
- Owner dashboard, inventory CRUD, reports, and low-stock view. Cashier dashboard, read-only inventory, their own sales, and POS checkout.
- Server-calculated sale totals and stock reductions inside one database transaction. Submitted prices/totals are ignored.
- Product and sale pagination, sale receipts, required database constraints, ten sample products, and focused API tests.
- Loading, empty, validation, and error states throughout the app.

## Local development

1. Create a Supabase project and copy its project URL and publishable/anon key.
2. Copy `frontend/.env.local.example` to `frontend/.env.local` and set those values. For local API use, set `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000`. Set `NEXT_PUBLIC_CURRENCY` to the ISO currency code you use, if different from USD.
3. Create a Python environment, install `requirements.txt`, and set local environment variables:

   ```powershell
   $env:SECRET_KEY = "local-development-only"
   $env:DEBUG = "True"
   $env:SUPABASE_URL = "https://your-project.supabase.co"
   $env:DATABASE_URL = "postgresql://..."
   $env:ALLOWED_HOSTS = "localhost,127.0.0.1"
   $env:CORS_ALLOWED_ORIGINS = "http://localhost:3000"
   ```

4. Run `python manage.py migrate`.
5. In Supabase SQL Editor, run `supabase/setup.sql` **after the migrations**. This installs the default cashier role/profile triggers, locks direct client access to the app tables, and inserts ten sample products.
6. Start the API with `python manage.py runserver` and the client from `frontend/` with `npm install` then `npm run dev`.
7. Sign up at `http://localhost:3000/signup`. New accounts are cashiers. To grant owner access, use the Supabase SQL Editor with the account email:

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"owner"}'::jsonb
   where email = 'owner@example.com';
   ```

   Sign out and sign in again to receive a token with the updated role. Do not put an owner role selector on public sign-up.

## API contract

All `/api/` endpoints except none require `Authorization: Bearer <Supabase access token>`. Requests use JSON. Missing/invalid tokens return 401; authenticated users without the required role return 403; missing records return 404; invalid input returns 400.

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET, POST | `/api/products/` | cashier/owner; owner creates | List products (optional `?page=N`) / create |
| GET, PATCH, DELETE | `/api/products/{id}/` | cashier reads; owner changes | Product detail and inventory maintenance |
| GET, POST | `/api/sales/` | cashier/owner | List sales (cashiers see only their own) / complete a sale |
| GET | `/api/sales/{id}/` | owner or owning cashier | Receipt detail |
| GET | `/api/analytics/` | cashier/owner (cashiers see their own sales totals) | Daily totals and low-stock products |

Sale request (the only accepted checkout inputs are product ids and quantities):

```json
{ "items": [{ "product_id": 3, "qty": 2 }] }
```

Successful checkout returns **201 Created**, with the server-calculated total, cashier id, timestamp, and receipt lines. Bad product/quantity/stock returns **400**; an unknown product returns **404**. The browser cannot set prices, totals, or cashier identity.

## Deploy

The frontend and API are separate deployments:

1. Deploy the API on Render using the included `render.yaml`. Set `DATABASE_URL` to the Supabase PostgreSQL connection string, `SUPABASE_URL` to the project URL, and `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS` to the exact Vercel origin.
2. After Render runs migrations, execute `supabase/setup.sql` in the Supabase SQL Editor. Enable email sign-up, set the Supabase Site URL to your Vercel URL, and allow the password recovery redirect `https://YOUR-FRONTEND.vercel.app/auth/reset-password`.
3. In Vercel, import the repository and set its **Root Directory** to `frontend`. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL` (the Render API URL), and `NEXT_PUBLIC_CURRENCY`, then deploy.
4. Sign up at `/signup`; the first account is a cashier. Grant owner access through the SQL shown above, then sign back in.

Only use an asymmetric Supabase JWT signing key supported by the project's JWKS endpoint (ES256/RS256). Never add the Supabase service-role key or database password to `NEXT_PUBLIC_*` variables or the frontend.

## Class activities / break-it challenge

- Agree on the sale JSON contract above before editing either client or server.
- Mock-first: the POS is driven by API product data; the preview on the landing page is illustrative. Compare the cart-only request to the server-built receipt response.
- In browser devtools, change the displayed product price or add a `total` to the request. Django ignores both and returns current database prices. On insufficient stock or other failure, it returns a specific 400 message that the checkout displays.
- Trace a successful click: client sends bearer token plus item ids/quantities → Django verifies the signed identity/role → one atomic transaction locks products, checks stock, recalculates prices and total, writes sale and lines, reduces inventory → 201 receipt → client refreshes stock and shows the receipt.
