# Ewa & Ember — Online Ordering Platform (Project 2)

Full-stack online ordering and kitchen management platform for **Ewa & Ember** (142 Rye Lane, Peckham, London SE15 4RZ), owned by **Mama Funmi (Mrs Funmilayo Bakare)**. Built on Next.js (App Router), Tailwind CSS, `shadcn/ui`, Supabase (Auth, PostgreSQL, Row Level Security, Realtime), and Stripe Checkout (**Test Mode only**).

> **Demo Project Notice:** This is a demonstration project built strictly on free-tier tooling and Stripe Test Mode (`pk_test_*` / `sk_test_*`). No real payments or charges are processed.

---

## Why SQL (PostgreSQL) Was Chosen Over NoSQL for Orders

For an online restaurant ordering platform handling real money, live dish availability, and kitchen fulfilment states, relational SQL (PostgreSQL via Supabase) provides strict structural guarantees that document-oriented NoSQL stores cannot enforce natively without complex application-level compensating logic. Every order in `orders` must reference a valid customer in `profiles`, and every line item in `order_items` must reference both an existing `orders` row and a canonical `menu_items` dish via foreign key constraints (`ON DELETE RESTRICT` on `menu_items` prevents historical receipts from losing dish references). PostgreSQL also enforces domain integrity right at the storage engine using `CHECK` constraints (`status IN ('New', 'Preparing', 'Ready', 'Delivered')`, `payment_status IN ('pending', 'paid')`, `quantity > 0`, `price >= 0`), ensures atomic consistency between order totals and line items, and provides native Row Level Security (RLS) so customers can never read or modify another customer's order even if queried directly through the Supabase client SDK.

---

## Tech Stack (Free-Tier Only)

- **Frontend & Server Routes:** Next.js (App Router, TypeScript), Tailwind CSS, `shadcn/ui` (Radix primitives), `lucide-react`
- **Database, Auth & Realtime:** Supabase Free Tier (reusing Project 1's `menu_items` table + new `profiles`, `orders`, and `order_items` tables)
- **Payments:** Stripe Checkout & Webhooks in **Test Mode**
- **Hosting:** Vercel or Netlify Free Tier

---

## Local Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure `.env.local`
Copy `.env.example` to `.env.local` and supply your Project 1 Supabase credentials plus Stripe **Test Mode** keys:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 3. Apply SQL Migration (`supabase/migrations/001_ordering_schema.sql`)
Run `supabase/migrations/001_ordering_schema.sql` in your Supabase SQL Editor (or via `supabase db push`). This creates:
- `public.profiles` + `on_auth_user_created` trigger (defaults every new user to `role = 'customer'`)
- `public.menu_items` compatibility check (`is_sold_out` boolean) + admin-only write RLS
- `public.orders` and `public.order_items` with foreign keys and strict RLS policies
- `supabase_realtime` publication for `orders` and `menu_items`

### 4. Promote Mama Funmi to Admin
After Mama Funmi signs up through `/login`, promote her profile in the Supabase SQL Editor:
```sql
UPDATE public.profiles
SET role = 'admin'
WHERE email = 'mamafunmi@example.com';
```

### 5. Run the App & Stripe Webhook Listener
```bash
npm run dev
```
In a separate terminal, forward Stripe test webhooks locally:
```bash
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```
Use Stripe test card `4242 4242 4242 4242` (any future expiry and 3-digit CVC) during checkout.
