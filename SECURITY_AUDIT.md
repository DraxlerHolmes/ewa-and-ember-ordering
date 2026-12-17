# Security Audit Report — Ewa & Ember Online Ordering Platform (Project 2)

**Audit Scope:** Full-stack code, SQL schema & RLS migration (`supabase/migrations/001_ordering_schema.sql`), Next.js App Router server routes, middleware, and secret hygiene.  
**Build & Static Checks Run After Final Edit:**
- `node node_modules/typescript/bin/tsc --noEmit`: **Passed** (exit code 0)
- `npm.cmd run lint` (`eslint .`): **Passed** (exit code 0, 0 errors/warnings)
- `npm.cmd run build` (`next build`): **Passed** (exit code 0, all 9 routes compiled)
- Pattern scan across `src/`: Verified `SUPABASE_SERVICE_ROLE_KEY` / `createAdminClient()` is imported **only** in server-side API route handlers (`/api/checkout` and `/api/webhooks/stripe`), zero `dangerouslySetInnerHTML`, zero `eval(`, and explicit guard rejecting `sk_live_` keys in `src/lib/stripe.ts`.

---

## 1. Row Level Security (RLS) & Database Integrity (`supabase/migrations/001_ordering_schema.sql`)

| Check | Status | Details |
| :--- | :--- | :--- |
| RLS enabled on all tables | **Verified in SQL** | `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` on `public.profiles`, `public.menu_items`, `public.orders`, and `public.order_items`. |
| Auto-provisioning customer role | **Verified in SQL** | Trigger `on_auth_user_created` calls `public.handle_new_user()` (`SECURITY DEFINER`, fixed `search_path = public`) and hardcodes `role = 'customer'`. |
| Privilege escalation prevention | **Verified in SQL** | `BEFORE UPDATE` trigger `trg_prevent_profile_role_escalation` raises an exception if an authenticated non-admin attempts to alter `profiles.role`. |
| Recursion-safe admin check | **Verified in SQL** | `public.is_admin()` (`SECURITY DEFINER`, `STABLE`, `search_path = public`) evaluates `profiles.role = 'admin'` without self-referential RLS recursion. |
| Customer order isolation | **Verified in SQL** | `orders` `SELECT` policy restricts reads to `customer_id = auth.uid() OR public.is_admin()`. `INSERT` enforces `customer_id = auth.uid() AND status = 'New' AND payment_status = 'pending'`. `UPDATE`/`DELETE` restricted to `public.is_admin()`. |
| Order item isolation & sold-out guard | **Verified in SQL** | `order_items` `SELECT` checks ownership of parent `orders` row. `INSERT` verifies parent order belongs to `auth.uid()`, `payment_status = 'pending'`, and `menu_items.is_sold_out = false`. |
| Menu write protection | **Verified in SQL** | `menu_items` allows `SELECT` for `anon`/`authenticated`; `INSERT`, `UPDATE`, and `DELETE` require `public.is_admin()`. |

---

## 2. Authentication & Route Authorization

- **Middleware (`src/middleware.ts`):** Refreshes `@supabase/ssr` session cookies, redirects unauthenticated requests on `/orders/*` and `/admin/*` to `/login`, and verifies `profiles.role === 'admin'` before allowing `/admin/*`.
- **Defense-in-Depth Server Checks:**
  - `src/app/admin/page.tsx` independently checks `supabase.auth.getUser()` and `profiles.role === 'admin'` before fetching any order data.
  - `src/app/orders/page.tsx` and `src/app/orders/success/page.tsx` verify `user` server-side and filter by `customer_id = user.id`.
- **Open-Redirect Protection:** `src/app/login/page.tsx` and `src/app/auth/callback/route.ts` sanitize `next` parameters to allow only single-slash relative paths (`startsWith("/") && !startsWith("//")`).

---

## 3. Stripe Test Mode, Price Integrity & Webhook Security

- **Test Mode Enforcement (`src/lib/stripe.ts`):** `getStripe()` explicitly throws if `STRIPE_SECRET_KEY` starts with `sk_live_`.
- **Server-Side Price & Quantity Validation (`src/app/api/checkout/route.ts`):**
  - Validates input schema with `zod` (`uuid` dish IDs, integer quantities `1..25`).
  - Re-queries `menu_items` from Supabase and computes `total_amount` strictly from database prices (client prices are never accepted).
  - Blocks checkout (`409 Conflict`) if any selected dish has `is_sold_out = true`.
  - Cleans up orphaned pending orders if Stripe session creation fails.
- **Webhook Signature Verification (`src/app/api/webhooks/stripe/route.ts`):**
  - Reads raw text body (`await request.text()`) and verifies `stripe-signature` via `stripe.webhooks.constructEvent(...)`.
  - Verifies `session.payment_status === 'paid'` and checks `session.amount_total` matches the order total in pence before idempotently updating `payment_status = 'paid'`.

---

## 4. Input & Secret Hygiene

- **Image URL Protocol Validation (`src/components/admin/AdminClient.tsx`):** Dish editor validates non-empty `image_url` values with `new URL(...)` to allow only `http:` and `https:` protocols.
- **Secrets Management:** `.gitignore` ignores `.env*` while keeping `.env.example` tracked. `.env.local` holds only local/test values and is never committed.
- **Operational Recommendations Before Public Deployment:**
  1. Apply `supabase/migrations/001_ordering_schema.sql` to the Supabase project and promote Mama Funmi's profile to `role = 'admin'`.
  2. Set `NEXT_PUBLIC_APP_URL` to your canonical `https://...` Vercel/Netlify domain in production environment variables so Checkout redirects do not fall back to request headers.
  3. Configure `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY` (`sk_test_...`), `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_...`), and production `STRIPE_WEBHOOK_SECRET` (`whsec_...`) in your hosting provider's environment settings.
  4. Execute a live end-to-end smoke test with Stripe test card `4242 4242 4242 4242` and verify RLS cross-user isolation against the live Supabase instance.
