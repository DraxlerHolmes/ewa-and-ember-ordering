import type { MenuCategory, OrderStatus } from "@/lib/types";

export const BRAND = {
  name: "Ewa & Ember",
  owner: 'Mama Funmi (Mrs Funmilayo Bakare)',
  location: "142 Rye Lane, Peckham, London SE15 4RZ",
  phoneDisplay: "020 7946 0123",
  hours: "Mon–Sat 8am–10pm · Sun 12pm–9pm",
  demoNotice:
    "Demo project — Ewa & Ember online ordering platform (Peckham, London). Stripe Test Mode only; no real charges are made.",
} as const;

export const MENU_CATEGORIES: MenuCategory[] = [
  "Mains",
  "Evening Grills",
  "Small Chops/Sides",
  "Drinks",
];

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  "New",
  "Preparing",
  "Ready",
  "Delivered",
];
