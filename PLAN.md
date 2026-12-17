# Ewa & Ember — Online Ordering Platform (Project 2) Implementation Plan

## 1. Overview & Brand Direction

- **Business:** Ewa & Ember (Peckham, London) — Owner: Mama Funmi (Mrs Funmilayo Bakare)
- **Objective:** Build Project 2, a full-stack online ordering and kitchen management platform integrated with the existing Project 1 Supabase project and `menu_items` table.
- **Visual System (`GEMINI.md`):**
  - **Palette:** Deep Green `#1F5135`, Warm Orange `#E8732A`, Cream `#FFF6E9` (plus accessible dark ink/surface tints derived from `#1F5135` and warm charcoal for contrast).
  - **Typography:** `Playfair Display` (editorial headings, dish titles, display numerals) and `Inter` (UI controls, tabular prices, order timestamps, status badges).
  - **Structural & Aesthetic Paradigm:** Designed as a bespoke **"Peckham Kitchen Pass & Order Ledger"** rather than a generic SaaS/template landing page—featuring an asymmetric editorial header, a live kitchen-pass status ticker, a two-pane menu & persistent docket/order tray on desktop (collapsing cleanly into a thumb-friendly tray on mobile), and a tactile Footer containing a clear **"Demo project"** disclaimer.
- **Strict Free-Tier & Secrets Guardrails:**
  - Next.js (App Router, TypeScript), Tailwind CSS, `shadcn/ui`, `lucide-react`.
  - Supabase Free Tier (reusing Project 1's Supabase instance and `menu_items` table).
  - Stripe **Test Mode only** (`pk_test_...`, `sk_test_...`, `whsec_...`, test cards only).
  - Vercel or Netlify Free Tier deployment.
  - All secrets stored exclusively in `.env.local` (never committed; `.env*` ignored in `.gitignore`).

---

## 2. System Architecture & User Flows

### 2.1 Proposed Repository Structure

```text
ewa-and-ember-ordering/
├── GEMINI.md
├── PLAN.md
├── README.md                          # Includes PostgreSQL vs NoSQL rationale
├── SECURITY_AUDIT.md                  # Day 5 pre-launch security audit report
├── .env.local                         # Local secrets only (gitignored)
├── .env.example                       # Placeholder variable names (no secrets)
├── supabase/
│   └── migrations/
│       └── 001_ordering_schema.sql    # All tables, triggers, indexes, RLS, realtime
├── src/
│   ├── app/
│   │   ├── layout.tsx                 # Playfair Display + Inter fonts, Cream/Green theme, Footer w/ Demo disclaimer
│   │   ├── page.tsx                   # Live Menu & Order Tray (Customer storefront)
│   │   ├── login/page.tsx             # Email sign-up / login via Supabase Auth
│   │   ├── auth/callback/route.ts     # Supabase auth code exchange
│   │   ├── orders/
│   │   │   ├── page.tsx               # Customer order history & real-time tracker
│   │   │   └── success/page.tsx       # Post-Stripe checkout confirmation & live status link
│   │   ├── admin/
│   │   │   └── page.tsx               # Protected Mama Funmi Kitchen & Menu Dashboard
│   │   └── api/
│   │       ├── checkout/route.ts      # Server-side validation + Stripe Test Checkout session
│   │       └── webhooks/
│   │           └── stripe/route.ts    # Signature-verified Stripe webhook -> marks order paid
│   ├── components/
│   │   ├── ui/                        # shadcn/ui primitives
│   │   ├── storefront/                # Menu grid/ledger, sold-out guards, cart docket
│   │   ├── orders/                    # Realtime order status stepper (New -> Preparing -> Ready -> Delivered)
│   │   └── admin/                     # Paid order queue, status controls, menu editor & sold-out toggle
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts              # Browser Supabase client (@supabase/ssr)
│   │   │   ├── server.ts              # Server Component / Route Handler Supabase client
│   │   │   └── admin.ts               # Service-role client (server-only, used solely by Stripe webhook)
│   │   ├── stripe.ts                  # Stripe Test Mode SDK singleton
│   │   └── types.ts                   # Shared TypeScript interfaces for profiles, menu_items, orders
│   └── middleware.ts                  # Session refresh + /admin & /orders route guards
```

### 2.2 Customer Flow

1. **Authentication (`/login`):**
   - Customers sign up or log in with email & password via Supabase Auth (`signUp` / `signInWithPassword`).
   - On `auth.users` insert, a Postgres trigger automatically provisions a `public.profiles` row with `role = 'customer'`.
2. **Live Menu Browsing (`/`):**
   - Server-rendered initial fetch of `menu_items` from Supabase, hydrated with a Supabase Realtime subscription so price updates and `is_sold_out` changes made by Mama Funmi reflect live.
   - **Sold-Out Enforcement (3-Layer Defense):**
     1. **UI Layer:** Dishes with `is_sold_out = true` display a high-contrast "Sold Out" stamp and disable the "Add to Order" button.
     2. **Cart Layer:** If an item becomes sold out while sitting in a customer's cart, it is flagged and blocked before checkout.
     3. **Server/Database Layer:** `POST /api/checkout` re-queries `menu_items` in Supabase, rejects any request containing `is_sold_out = true` items, and RLS on `order_items` also blocks inserting sold-out items.
3. **Cart & Stripe Test Checkout (`/api/checkout`):**
   - Authenticated customer submits cart items (`menuItemId`, `quantity`).
   - Server validates quantities, fetches authoritative prices and `is_sold_out` flags from Supabase `menu_items` (never trusting client prices), computes `total_amount`, inserts an `orders` row (`status = 'New'`, `payment_status = 'pending'`) and `order_items` rows, creates a Stripe Checkout Session in **Test Mode** (`currency: 'gbp'`, `metadata: { order_id, customer_id }`), stores `stripe_session_id` on the order, and returns the Checkout URL.
4. **Payment Confirmation & Webhook (`/api/webhooks/stripe`):**
   - Customer completes payment on Stripe Hosted Checkout using a Stripe test card (e.g., `4242 4242 ...`).
   - Stripe sends `checkout.session.completed` to `/api/webhooks/stripe`.
   - The handler verifies `stripe-signature` using the raw request body and `STRIPE_WEBHOOK_SECRET`, confirms `session.payment_status === 'paid'`, and idempotently updates `orders.payment_status = 'paid'` via the server-only service-role Supabase client.
5. **Real-Time Order Tracking (`/orders` & `/orders/success`):**
   - Customer views their own orders (enforced by RLS `customer_id = auth.uid()`).
   - A Supabase Realtime `postgres_changes` channel updates order progress live across:
     `New` → `Preparing` → `Ready` → `Delivered`.

### 2.3 Mama Funmi (Admin) Flow

1. **Access Control (`/admin`):**
   - Protected in `middleware.ts` and inside the `/admin` Server Component: verifies active Supabase session and confirms `profiles.role === 'admin'`. Unauthenticated users are redirected to `/login`; non-admin customers receive an access-denied state / redirect.
   - All admin mutations are additionally enforced by PostgreSQL RLS policies (`public.is_admin()`).
2. **Incoming Paid Orders Queue:**
   - Displays incoming paid orders (`payment_status = 'paid'`) ordered newest-first, subscribed to Supabase Realtime so new orders appear immediately as Stripe webhooks land.
   - Each order ticket shows customer details, itemised dishes (`order_items` joined with `menu_items`), quantities, unit prices, total in GBP, and timestamp.
3. **Order Status Management:**
   - Mama Funmi advances orders along `'New'` → `'Preparing'` → `'Ready'` → `'Delivered'` via Server Actions / authenticated mutations.
4. **Menu & Sold-Out Control:**
   - Inline editor to add new dishes, update dish names/descriptions/categories/prices, and one-tap toggle `is_sold_out` (`true`/`false`) on `menu_items`. Changes immediately sync to the live customer storefront.

---

## 3. Database Schema & SQL Migration (`supabase/migrations/001_ordering_schema.sql`)

All schema changes, triggers, indexes, and RLS policies will live in `supabase/migrations/001_ordering_schema.sql` and never be constructed ad-hoc via dashboard clicks.

> **Pre-migration check (Day 3):** Before running `001_ordering_schema.sql`, inspect the existing Project 1 `public.menu_items` table columns and primary key type (`uuid` vs `bigint`/`integer`) so `order_items.menu_item_id` matches `menu_items(id)` cleanly and existing Project 1 data is preserved.

### 3.1 Tables & Trigger Design

1. **`public.profiles`**
   - `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
   - `email text NOT NULL`
   - `full_name text`
   - `role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin'))`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `updated_at timestamptz NOT NULL DEFAULT now()`
   - **Auto-provisioning Trigger (`on_auth_user_created`):**
     - `AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();`
     - `handle_new_user()` (`SECURITY DEFINER`, `SET search_path = public`) inserts `(id, email, full_name, 'customer')` using `COALESCE(new.raw_user_meta_data->>'full_name', '')`, guaranteeing every new sign-up starts strictly as `'customer'`.
   - **Role Protection:** Prevent authenticated customers from escalating their own `role` to `'admin'` via a `BEFORE UPDATE` trigger (or strict RLS `WITH CHECK`) that rejects `role` changes unless executed by a privileged DB role / existing admin.

2. **`public.menu_items` (Shared from Project 1)**
   - Preserve existing Project 1 rows and columns.
   - Safely add `is_sold_out` if not already present:
     ```sql
     ALTER TABLE public.menu_items
       ADD COLUMN IF NOT EXISTS is_sold_out boolean NOT NULL DEFAULT false;
     ```

3. **`public.orders`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT`
   - `status text NOT NULL DEFAULT 'New' CHECK (status IN ('New', 'Preparing', 'Ready', 'Delivered'))`
   - `payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid'))`
   - `total_amount numeric(10, 2) NOT NULL CHECK (total_amount >= 0)` (or matching Project 1 price unit)
   - `stripe_session_id text UNIQUE`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `updated_at timestamptz NOT NULL DEFAULT now()`

4. **`public.order_items`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE`
   - `menu_item_id <same type as menu_items.id> NOT NULL REFERENCES public.menu_items(id) ON DELETE RESTRICT`
   - `quantity integer NOT NULL CHECK (quantity > 0)`
   - `unit_price numeric(10, 2) NOT NULL CHECK (unit_price >= 0)`

### 3.2 Row Level Security (RLS) & Policies

Enable RLS on all four tables:
```sql
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
```

Define a `SECURITY DEFINER` helper `public.is_admin()` (`SET search_path = public`) checking `EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')` to avoid recursive policy evaluation on `profiles`.

| Table | `SELECT` | `INSERT` | `UPDATE` | `DELETE` |
| :--- | :--- | :--- | :--- | :--- |
| **`profiles`** | Own row (`id = auth.uid()`) OR `is_admin()` | Trigger-only (no direct client insert needed) | Own row (`id = auth.uid()`) with `role` unchanged, OR `is_admin()` | Admin only (`is_admin()`) |
| **`menu_items`** | Public read (`true`) so visitors/customers can view live menu & sold-out status | `is_admin()` only | `is_admin()` only | `is_admin()` only |
| **`orders`** | `customer_id = auth.uid() OR is_admin()` | `customer_id = auth.uid()` AND `payment_status = 'pending'` AND `status = 'New'` | `is_admin()` only (Stripe webhook uses service-role server-side after signature verification) | `is_admin()` only |
| **`order_items`** | Parent order owned by `auth.uid()` OR `is_admin()` | Parent order owned by `auth.uid()`, `payment_status = 'pending'`, and referenced `menu_item` has `is_sold_out = false` | `is_admin()` only | `is_admin()` only |

### 3.3 Indexes & Realtime

- Indexes on `orders(customer_id, created_at DESC)`, `orders(payment_status, status)`, `orders(stripe_session_id)`, and `order_items(order_id)`.
- Add `public.orders` and `public.menu_items` to the `supabase_realtime` publication so customer trackers, live sold-out badges, and Mama Funmi's kitchen board update in real time.

---

## 4. Stripe Checkout & Webhook Integration

### 4.1 `POST /api/checkout` (Create Checkout Session)
1. Verify authenticated user via `supabase.auth.getUser()`; return `401` if unauthenticated.
2. Parse and validate request payload (`items: [{ menuItemId, quantity }]`, `quantity` integer `>= 1` and `<= 50`).
3. Query `menu_items` from Supabase for all requested IDs.
   - If any dish does not exist → return `404`.
   - If any dish has `is_sold_out === true` → return `409 Conflict` with dish name(s) so the UI informs the customer.
4. Calculate `unit_price` and `total_amount` strictly on the server from DB prices.
5. Insert `orders` row (`customer_id: user.id`, `status: 'New'`, `payment_status: 'pending'`, `total_amount`) and matching `order_items` rows.
6. Create Stripe Checkout Session (`mode: 'payment'`, `currency: 'gbp'`, `customer_email: user.email`, `line_items` in pence `Math.round(price * 100)`, `metadata: { order_id, customer_id }`, `success_url: .../orders/success?session_id={CHECKOUT_SESSION_ID}`, `cancel_url: .../?canceled=1`).
7. Update `orders.stripe_session_id = session.id` (if Stripe call fails, delete/clean up the orphaned pending order).
8. Return `{ url: session.url }`.

### 4.2 `POST /api/webhooks/stripe` (Verify Signature & Mark Order Paid)
1. Read raw body via `await request.text()` and `stripe-signature` header.
2. Verify signature using `stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET!)`; return `400` on invalid/missing signature.
3. On `checkout.session.completed` (and `checkout.session.async_payment_succeeded`):
   - Verify `session.payment_status === 'paid'`.
   - Extract `orderId = session.metadata?.order_id`.
   - Using the server-only Supabase service-role client (`SUPABASE_SERVICE_ROLE_KEY`), verify the order exists (matching `id` / `stripe_session_id`) and idempotently update `payment_status = 'paid'` where `payment_status = 'pending'`.
4. Return `200 { received: true }`.

---

## 5. 3-Day Execution Breakdown

### Day 3 — Database Migrations, RLS & Supabase Auth
- Scaffold Next.js App Router + TypeScript + Tailwind CSS + `shadcn/ui` + `lucide-react`.
- Configure `Playfair Display` & `Inter` via `next/font/google`, brand CSS tokens (`#1F5135`, `#E8732A`, `#FFF6E9`), and `.env.local` / `.gitignore` hygiene.
- Inspect Project 1's existing `menu_items` schema in Supabase.
- Author and apply `supabase/migrations/001_ordering_schema.sql` (`profiles`, `handle_new_user` trigger, `menu_items.is_sold_out`, `orders`, `order_items`, RLS policies, indexes, Realtime).
- Promote Mama Funmi's account to `role = 'admin'` securely via SQL / documented seed step.
- Implement `@supabase/ssr` browser/server clients, `middleware.ts`, and `/login` (email sign-up & login) + sign-out flow.
- **Verification:** Confirm new user sign-up creates a `customer` profile automatically and RLS blocks cross-customer order reads and non-admin menu edits.

### Day 4 — Customer Storefront, Cart & Stripe Test Checkout + Webhook
- Build the Ewa & Ember storefront (`/`) in the Kitchen Pass & Order Ledger layout with category navigation, `is_sold_out` badges/disabled buttons, and persistent cart docket.
- Implement `POST /api/checkout` with server-side price lookup and sold-out rejection.
- Implement `POST /api/webhooks/stripe` with signature verification and idempotent `paid` status update.
- Build `/orders/success` and `/orders` with Supabase Realtime subscription for live `New` → `Preparing` → `Ready` → `Delivered` updates.
- **Verification:** Test end-to-end flow locally using `stripe listen --forward-to localhost:3000/api/webhooks/stripe` and Stripe `4242` test card; confirm sold-out dishes cannot be added or checked out via API.

### Day 5 — Mama Funmi Admin Dashboard, Security Audit & Deployment
- Build protected `/admin` dashboard:
  - Live paid order queue with Realtime updates and status advancement controls (`New` → `Preparing` → `Ready` → `Delivered`).
  - Menu management panel: create dishes, edit price/details, and one-tap toggle `is_sold_out`.
- Run a thorough security audit (RLS policies, admin route & server action guards, webhook signature & raw-body checks, price/quantity tampering checks, `.env*` git history check, no live Stripe keys) and document findings + remediation in `SECURITY_AUDIT.md`.
- Write `README.md` including setup instructions, test card notes, and the required paragraph explaining **why SQL (PostgreSQL) was chosen over NoSQL for orders** (ACID transactions across `orders` and `order_items`, foreign-key referential integrity with `profiles` and `menu_items`, `CHECK` constraints, and row-level security).
- Deploy to Vercel (or Netlify) Free Tier, configure production Test Mode env vars and Stripe test webhook endpoint, and smoke-test live customer ordering + admin updates.

---

## 6. Pending Approval

No application code has been written yet. Please review `PLAN.md` and confirm if you would like any adjustments before I begin **Day 3** implementation.
