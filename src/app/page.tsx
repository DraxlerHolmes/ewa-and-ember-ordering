import { createClient } from "@/lib/supabase/server";
import type { MenuItem } from "@/lib/types";
import { StorefrontClient } from "@/components/storefront/StorefrontClient";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{ canceled?: string; unauthorized?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const supabase = await createClient();

  const [menuResult, userResult] = await Promise.all([
    supabase
      .from("menu_items")
      .select("*")
      .order("category", { ascending: true })
      .order("name", { ascending: true }),
    supabase.auth.getUser(),
  ]);

  const menuItems = ((menuResult.data ?? []) as MenuItem[]).map((item) => ({
    ...item,
    price: Number(item.price),
  }));

  const user = userResult.data.user;

  return (
    <StorefrontClient
      initialMenuItems={menuItems}
      isAuthenticated={Boolean(user)}
      userEmail={user?.email ?? null}
      canceledCheckout={params.canceled === "1"}
      adminUnauthorized={params.unauthorized === "admin"}
    />
  );
}
