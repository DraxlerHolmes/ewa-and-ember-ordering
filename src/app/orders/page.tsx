import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { OrderWithDetails } from "@/lib/types";
import { OrdersClient } from "@/components/orders/OrdersClient";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/orders");
  }

  const { data } = await supabase
    .from("orders")
    .select(
      `
      *,
      order_items (
        id,
        order_id,
        menu_item_id,
        quantity,
        unit_price,
        menu_items (
          id,
          name,
          category,
          image_url
        )
      )
    `
    )
    .eq("customer_id", user.id)
    .order("created_at", { ascending: false });

  const orders = ((data ?? []) as OrderWithDetails[]).map((order) => ({
    ...order,
    total_amount: Number(order.total_amount),
  }));

  return <OrdersClient userId={user.id} initialOrders={orders} />;
}
