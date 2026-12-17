import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    return NextResponse.json(
      { error: "Missing Stripe webhook signature or secret configuration." },
      { status: 400 }
    );
  }

  const rawBody = await request.text();
  const stripe = getStripe();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Invalid webhook signature.";
    return NextResponse.json(
      { error: `Webhook signature verification failed: ${message}` },
      { status: 400 }
    );
  }

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object as Stripe.Checkout.Session;

    if (session.payment_status !== "paid") {
      return NextResponse.json({ received: true, ignored: "not_paid" });
    }

    const orderId = session.metadata?.order_id;
    const adminSupabase = createAdminClient();

    // Look up order by metadata.order_id or fallback to stripe_session_id
    const query = orderId
      ? adminSupabase
          .from("orders")
          .select("id, total_amount, payment_status")
          .eq("id", orderId)
          .single()
      : adminSupabase
          .from("orders")
          .select("id, total_amount, payment_status")
          .eq("stripe_session_id", session.id)
          .single();

    const { data: order, error: lookupError } = await query;

    if (lookupError || !order) {
      return NextResponse.json(
        { error: "Matching order not found for Stripe session." },
        { status: 404 }
      );
    }

    // Verify amount paid matches order total (defense against tampered/mismatched sessions)
    const expectedPence = Math.round(Number(order.total_amount) * 100);
    if (
      typeof session.amount_total === "number" &&
      session.amount_total !== expectedPence
    ) {
      return NextResponse.json(
        { error: "Payment amount mismatch." },
        { status: 400 }
      );
    }

    if (order.payment_status !== "paid") {
      const { error: updateError } = await adminSupabase
        .from("orders")
        .update({
          payment_status: "paid",
          stripe_session_id: session.id,
        })
        .eq("id", order.id)
        .eq("payment_status", "pending");

      if (updateError) {
        return NextResponse.json(
          { error: "Failed to update order payment status." },
          { status: 500 }
        );
      }
    }
  }

  return NextResponse.json({ received: true });
}
