import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Clock, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatGbp, formatTicketCode } from "@/lib/formatters";
import type { OrderWithDetails } from "@/lib/types";
import { SuccessCartClearer } from "@/components/orders/SuccessCartClearer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

interface OrderSuccessPageProps {
  searchParams: Promise<{ session_id?: string }>;
}

export default async function OrderSuccessPage({
  searchParams,
}: OrderSuccessPageProps) {
  const { session_id: sessionId } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/orders");
  }

  let order: OrderWithDetails | null = null;
  if (sessionId) {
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
      .eq("stripe_session_id", sessionId)
      .maybeSingle();

    order = (data as OrderWithDetails | null) ?? null;
  }

  return (
    <div className="bg-kitchen-ledger min-h-[calc(100vh-8rem)] px-4 py-14 sm:px-6">
      <SuccessCartClearer />
      <div className="mx-auto max-w-xl">
        <Card className="border-[#1f5135]/25 shadow-md">
          <CardHeader className="border-b border-[#e2d1b7] bg-[#1f5135] text-[#fff6e9] rounded-t-xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#e8732a]">
              <CheckCircle2 className="h-4 w-4" />
              <span>Stripe Test Checkout Complete</span>
            </div>
            <CardTitle className="text-2xl text-[#fff6e9]">
              Thank you — your order is heading to Mama Funmi&apos;s pass
            </CardTitle>
          </CardHeader>

          <CardContent className="space-y-5 pt-6">
            {order ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e2d1b7] bg-[#fff6e9] p-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-[#4c5d52]">
                      Kitchen Ticket
                    </p>
                    <p className="font-serif text-2xl font-bold text-[#1f5135] tabular-nums">
                      {formatTicketCode(order.id)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        order.payment_status === "paid" ? "paid" : "muted"
                      }
                    >
                      {order.payment_status === "paid"
                        ? "Paid"
                        : "Confirming Webhook..."}
                    </Badge>
                    <Badge variant="accent">{order.status}</Badge>
                  </div>
                </div>

                <ul className="divide-y divide-[#e2d1b7] text-sm">
                  {order.order_items.map((line) => (
                    <li
                      key={line.id}
                      className="flex items-center justify-between py-2"
                    >
                      <span>
                        <strong className="text-[#1f5135] tabular-nums">
                          {line.quantity}×
                        </strong>{" "}
                        {line.menu_items?.name ?? "Dish"}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatGbp(Number(line.unit_price) * line.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex items-center justify-between border-t border-dashed border-[#e2d1b7] pt-3">
                  <span className="text-sm font-medium text-[#4c5d52]">
                    Total Paid
                  </span>
                  <span className="font-serif text-2xl font-bold text-[#1f5135] tabular-nums">
                    {formatGbp(order.total_amount)}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-start gap-3 rounded-lg border border-[#e2d1b7] bg-[#fff6e9] p-4 text-sm text-[#4c5d52]">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#e8732a]" />
                <p>
                  Your Stripe Test Mode payment was received. View your live
                  order tracker below—Stripe&apos;s webhook marks your docket as{" "}
                  <strong className="text-[#1f5135]">Paid</strong> automatically.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button asChild variant="accent" size="lg" className="flex-1">
                <Link href="/orders">
                  Track Live Kitchen Status
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/">Back to Menu</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
