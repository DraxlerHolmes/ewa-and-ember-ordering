import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import type { MenuItem } from "@/lib/types";

const checkoutSchema = z.object({
  items: z
    .array(
      z.object({
        menuItemId: z.string().uuid(),
        quantity: z.number().int().min(1).max(25),
      })
    )
    .min(1, "Your order docket cannot be empty.")
    .max(30, "Maximum 30 distinct dishes per order."),
});

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in before placing an order." },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();
    const parsed = checkoutSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid checkout payload.",
        },
        { status: 400 }
      );
    }

    // Merge any duplicate menuItemIds safely
    const quantityByItemId = new Map<string, number>();
    for (const entry of parsed.data.items) {
      const current = quantityByItemId.get(entry.menuItemId) ?? 0;
      quantityByItemId.set(
        entry.menuItemId,
        Math.min(current + entry.quantity, 25)
      );
    }

    const itemIds = Array.from(quantityByItemId.keys());

    // Fetch authoritative prices and availability from Supabase
    const { data: dbItems, error: menuError } = await supabase
      .from("menu_items")
      .select("id, name, description, price, is_sold_out, image_url")
      .in("id", itemIds);

    if (menuError) {
      return NextResponse.json(
        { error: "Could not verify menu availability." },
        { status: 500 }
      );
    }

    const itemMap = new Map<string, MenuItem>();
    for (const row of (dbItems ?? []) as MenuItem[]) {
      itemMap.set(row.id, row);
    }

    // Ensure every requested dish exists
    for (const id of itemIds) {
      if (!itemMap.has(id)) {
        return NextResponse.json(
          { error: "One or more selected dishes are no longer on the menu." },
          { status: 404 }
        );
      }
    }

    // Block sold-out dishes server-side
    const soldOutNames = itemIds
      .map((id) => itemMap.get(id)!)
      .filter((item) => item.is_sold_out)
      .map((item) => item.name);

    if (soldOutNames.length > 0) {
      return NextResponse.json(
        {
          error: `Sold out: ${soldOutNames.join(", ")}. Please remove sold-out dishes from your docket.`,
        },
        { status: 409 }
      );
    }

    // Compute total strictly on the server
    let totalPence = 0;
    const verifiedLines = itemIds.map((id) => {
      const item = itemMap.get(id)!;
      const quantity = quantityByItemId.get(id)!;
      const unitPrice = Number(item.price);
      const unitPence = Math.round(unitPrice * 100);
      totalPence += unitPence * quantity;
      return { item, quantity, unitPrice, unitPence };
    });

    const totalAmount = Number((totalPence / 100).toFixed(2));

    // Insert pending order via RLS-scoped customer client
    const { data: createdOrder, error: orderError } = await supabase
      .from("orders")
      .insert({
        customer_id: user.id,
        status: "New",
        payment_status: "pending",
        total_amount: totalAmount,
      })
      .select("id")
      .single();

    if (orderError || !createdOrder) {
      return NextResponse.json(
        {
          error:
            orderError?.message ||
            "Could not create order record. Please try again.",
        },
        { status: 500 }
      );
    }

    const orderItemsPayload = verifiedLines.map((line) => ({
      order_id: createdOrder.id,
      menu_item_id: line.item.id,
      quantity: line.quantity,
      unit_price: line.unitPrice,
    }));

    const { error: itemsError } = await supabase
      .from("order_items")
      .insert(orderItemsPayload);

    const adminSupabase = createAdminClient();

    if (itemsError) {
      await adminSupabase.from("orders").delete().eq("id", createdOrder.id);
      return NextResponse.json(
        { error: "Could not save order items. Please try again." },
        { status: 500 }
      );
    }

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

    const stripe = getStripe();

    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        customer_email: user.email ?? undefined,
        line_items: verifiedLines.map((line) => ({
          quantity: line.quantity,
          price_data: {
            currency: "gbp",
            unit_amount: line.unitPence,
            product_data: {
              name: line.item.name,
              description: line.item.description || undefined,
              images: line.item.image_url ? [line.item.image_url] : undefined,
            },
          },
        })),
        metadata: {
          order_id: createdOrder.id,
          customer_id: user.id,
        },
        success_url: `${appUrl}/orders/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/?canceled=1`,
      });

      await adminSupabase
        .from("orders")
        .update({ stripe_session_id: session.id })
        .eq("id", createdOrder.id);

      return NextResponse.json({ url: session.url });
    } catch {
      await adminSupabase.from("orders").delete().eq("id", createdOrder.id);
      return NextResponse.json(
        { error: "Stripe Checkout session creation failed." },
        { status: 502 }
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Unexpected error preparing checkout." },
      { status: 500 }
    );
  }
}
