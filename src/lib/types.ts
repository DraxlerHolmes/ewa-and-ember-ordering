export type MenuCategory =
  | "Mains"
  | "Evening Grills"
  | "Small Chops/Sides"
  | "Drinks";

export type UserRole = "customer" | "admin";

export type OrderStatus = "New" | "Preparing" | "Ready" | "Delivered";

export type PaymentStatus = "pending" | "paid";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  description: string;
  price: number;
  is_evening_only: boolean;
  is_sold_out: boolean;
  image_url: string | null;
  created_at: string;
}

export interface OrderItemWithDish {
  id: string;
  order_id: string;
  menu_item_id: string;
  quantity: number;
  unit_price: number;
  menu_items: {
    id: string;
    name: string;
    category: MenuCategory;
    image_url: string | null;
  } | null;
}

export interface OrderWithDetails {
  id: string;
  customer_id: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  total_amount: number;
  stripe_session_id: string | null;
  created_at: string;
  updated_at: string;
  profiles?: {
    email: string;
    full_name: string;
  } | null;
  order_items: OrderItemWithDish[];
}

export interface CartEntry {
  item: MenuItem;
  quantity: number;
}
