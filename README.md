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

   Set `SUPABASE_JWT_SECRET` on the Django server only if the Supabase project uses HS256 signing. Asymmetric ES256/RS256 projects use the project's JWKS endpoint.

4. Run `python manage.py migrate` with `DATABASE_URL` pointing to the PostgreSQL database for this same Supabase project. This creates `shop_users`, `products`, `sales`, and `sale_items`; the SQL setup below depends on them.
5. In Supabase SQL Editor, run `supabase/setup.sql` **after the migrations**. This installs the default cashier role/profile triggers, backfills existing accounts that have no role as unapproved cashiers, requires owner approval for new cashiers, locks direct client access to the app tables, and inserts ten sample products. It is safe to rerun to repair profiles for accounts created before the triggers were installed.
6. Start the API with `python manage.py runserver` and the client from `frontend/` with `npm install` then `npm run dev`.
7. Create the owner account at `http://localhost:3000/signup` with the display name `Owner1` and the owner's email. New accounts start as unapproved cashiers. In Supabase SQL Editor, grant the owner role and approval to that account:

   ```sql
   update auth.users
   set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"full_name":"Owner1"}'::jsonb,
       raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"owner","approved":true}'::jsonb
   where email = 'owner@example.com';
   ```

   Replace the example email with the owner's email, then sign in again to receive the owner role. If sign-in reports a missing shop role, run `supabase/setup.sql` first, then run this owner-grant query for the owner's exact email and sign in again. Do not put an owner role selector on public sign-up. The owner can approve cashiers from **Team approvals** after setting `SUPABASE_SERVICE_ROLE_KEY` on the Django server.

## API contract

All `/api/` endpoints require `Authorization: Bearer <Supabase access token>`. Requests use JSON. Missing/invalid tokens return 401; authenticated users without the required role return 403; missing records return 404; invalid input returns 400. `GET /api/auth/me/` returns the server-verified user id, email, and role.

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/api/auth/me/` | approved cashier/owner | Verify the access token and return the current user |
| GET | `/api/auth/cashiers/pending/` | owner | List cashier accounts awaiting approval |
| POST | `/api/auth/cashiers/{id}/approve/` | owner | Approve a pending cashier account |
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

1. Deploy the API on Render using the included `render.yaml`. Set `DATABASE_URL` to the PostgreSQL connection string for the same Supabase project used by `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` to the Supabase service-role key, and `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS` to the exact Vercel origin. Keep the service-role key on the server only. Render runs Django migrations at deploy time.
2. After migrations succeed, execute `supabase/setup.sql` in the Supabase SQL Editor. If the application tables are missing, verify `DATABASE_URL` points to this Supabase project and redeploy the API to run migrations before retrying. This also repairs existing role-less accounts as unapproved cashiers. Enable email sign-up, set the Supabase Site URL to your Vercel URL, and allow the password recovery redirect `https://YOUR-FRONTEND.vercel.app/auth/reset-password`.
3. In Vercel, import the repository and set its **Root Directory** to `frontend`. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL` (the Render API URL), and `NEXT_PUBLIC_CURRENCY`, then deploy.
4. Configure the Vercel environment variables for **Production, Preview, and Development** as needed, then redeploy. Sign up the owner using display name `Owner1`, and grant owner access using the SQL shown above. Cashier sign-ups remain blocked until the owner approves them from Team approvals.

Asymmetric Supabase JWT signing keys (ES256/RS256) are verified through the project's JWKS endpoint. Legacy HS256 tokens are supported only when `SUPABASE_JWT_SECRET` is set on the Django server. Keep that secret server-side; never add it, the Supabase service-role key, or the database password to `NEXT_PUBLIC_*` variables or the frontend.

## Class activities / break-it challenge

- Agree on the sale JSON contract above before editing either client or server.
- Mock-first: the POS is driven by API product data; the preview on the landing page is illustrative. Compare the cart-only request to the server-built receipt response.
- In browser devtools, change the displayed product price or add a `total` to the request. Django ignores both and returns current database prices. On insufficient stock or other failure, it returns a specific 400 message that the checkout displays.
- Trace a successful click: client sends bearer token plus item ids/quantities → Django verifies the signed identity/role → one atomic transaction locks products, checks stock, recalculates prices and total, writes sale and lines, reduces inventory → 201 receipt → client refreshes stock and shows the receipt.
