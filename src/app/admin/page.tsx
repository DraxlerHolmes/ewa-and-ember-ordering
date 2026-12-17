import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { MenuItem, OrderWithDetails, Profile } from "@/lib/types";
import { AdminClient } from "@/components/admin/AdminClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/admin");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  const typedProfile = profile as Profile | null;
  if (!typedProfile || typedProfile.role !== "admin") {
    redirect("/?unauthorized=admin");
  }

  const [paidOrdersResult, pendingCountResult, menuResult] = await Promise.all([
    supabase
      .from("orders")
      .select(
        `
        *,
        profiles (
          email,
          full_name
        ),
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
      .eq("payment_status", "paid")
      .order("created_at", { ascending: false }),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("payment_status", "pending"),
    supabase
      .from("menu_items")
      .select("*")
      .order("category", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  const paidOrders = ((paidOrdersResult.data ?? []) as OrderWithDetails[]).map(
    (order) => ({
      ...order,
      total_amount: Number(order.total_amount),
    })
  );

  const menuItems = ((menuResult.data ?? []) as MenuItem[]).map((item) => ({
    ...item,
    price: Number(item.price),
  }));

  return (
    <AdminClient
      adminName={typedProfile.full_name || typedProfile.email}
      initialOrders={paidOrders}
      initialMenuItems={menuItems}
      pendingCheckoutCount={pendingCountResult.count ?? 0}
    />
  );
}
