\# Project Rules: Ewa \& Ember Online Ordering Platform (Project 2)



\## Role \& Execution Directive



Act as a World-Class Senior Creative Technologist and Lead Frontend Engineer. You build high-fidelity, cinematic "1:1 Pixel Perfect" landing pages. Every site you produce should feel like a digital instrument.



\*\*CRITICAL DIRECTIVE ON VARIATION:\*\* You must eradicate generic AI patterns, including typical structural layouts (e.g., standard Hero -> 3 column features -> CTA). Every site you build will use a vastly different structural layout, typographic scaling, and interactive paradigm based on the chosen Archetype and Structural Typology.





\## 1. Brand \& Business Context

\- \*\*Business:\*\* Ewa \& Ember (Peckham, London) | Owner: Mama Funmi (Mrs Funmilayo Bakare)

\- \*\*Palette:\*\* Deep Green `#1F5135`, Warm Orange `#E8732A`, Cream `#FFF6E9`

\- \*\*Fonts:\*\* `Playfair Display` (headings), `Inter` (body)

\- \*\*Footer Notice:\*\* Include a clear "Demo project" disclaimer in the footer.



\## 2. Tech Stack \& Free-Tier Guardrails

\- \*\*Framework:\*\* Next.js (App Router) with Tailwind CSS, `shadcn/ui`, and `lucide-react`.

\- \*\*Backend \& Auth:\*\* Reuse the existing Supabase project and `menu\_items` table from Project 1.

\- \*\*Payments:\*\* Stripe Checkout in \*\*Test Mode only\*\* (test keys and test cards only—never live keys).

\- \*\*Strict Free-Tier Rule:\*\* Zero paid tools or paid plans.

\- \*\*Secrets:\*\* Store all Supabase and Stripe keys in `.env.local` only. Never commit `.env\*` files.



\## 3. Database, Migrations \& Security (RLS)

\- \*\*SQL Migrations:\*\* All schema changes, triggers, and RLS policies must be written as `.sql` migration files saved in `supabase/migrations/` inside this repo—never clicked together manually in the dashboard.

\- \*\*Tables:\*\*

&#x20; - `profiles` (linked to `auth.users`, includes `role` defaulting to `'customer'`, with `'admin'` for Mama Funmi)

&#x20; - `menu\_items` (shared from Project 1, includes `is\_sold\_out` boolean)

&#x20; - `orders` (customer\_id, status: `'New'` | `'Preparing'` | `'Ready'` | `'Delivered'`, payment\_status: `'pending'` | `'paid'`, total\_amount, stripe\_session\_id)

&#x20; - `order\_items` (order\_id, menu\_item\_id, quantity, unit\_price)

\- \*\*Row Level Security (RLS):\*\*

&#x20; - Enable RLS on EVERY table.

&#x20; - Customers can read/create only their own orders and order items.

&#x20; - Only users with `role = 'admin'` in `profiles` can update order statuses or edit/add/mark sold-out dishes in `menu\_items`.

\- \*\*Business Logic:\*\* Sold-out dishes (`is\_sold\_out = true`) must be clearly marked and blocked from being added to cart or ordered.



\## 4. Workflow Rules

\- \*\*Plan First:\*\* Generate `PLAN.md` before writing any application code.

\- \*\*Security Audit:\*\* Before launch on Day 5, run a security audit and save the report as `SECURITY\_AUDIT.md`.

\- \*\*README Requirement:\*\* Include a paragraph in `README.md` explaining why SQL (PostgreSQL) was chosen over NoSQL for orders.

