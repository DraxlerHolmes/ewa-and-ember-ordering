"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  PackageCheck,
  ReceiptText,
  Sparkles,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ORDER_STATUS_FLOW } from "@/lib/constants";
import {
  formatGbp,
  formatOrderTime,
  formatTicketCode,
} from "@/lib/formatters";
import type { OrderStatus, OrderWithDetails } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface OrdersClientProps {
  userId: string;
  initialOrders: OrderWithDetails[];
}

const STATUS_META: Record<
  OrderStatus,
  { label: string; description: string; icon: typeof Clock }
> = {
  New: {
    label: "New",
    description: "Docket received at the Peckham kitchen pass",
    icon: Sparkles,
  },
  Preparing: {
    label: "Preparing",
    description: "Mama Funmi & team are cooking your order",
    icon: ChefHat,
  },
  Ready: {
    label: "Ready",
    description: "Packed and waiting hot at the pass",
    icon: PackageCheck,
  },
  Delivered: {
    label: "Delivered",
    description: "Order handed over — enjoy your meal",
    icon: CheckCircle2,
  },
};

export function OrdersClient({ userId, initialOrders }: OrdersClientProps) {
  const [orders, setOrders] = useState<OrderWithDetails[]>(initialOrders);

  useEffect(() => {
    const supabase = createClient();

    async function refreshOrders() {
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
        .eq("customer_id", userId)
        .order("created_at", { ascending: false });

      if (data) {
        setOrders(
          (data as OrderWithDetails[]).map((o) => ({
            ...o,
            total_amount: Number(o.total_amount),
          }))
        );
      }
    }

    const channel = supabase
      .channel(`customer-orders-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `customer_id=eq.${userId}`,
        },
        () => {
          void refreshOrders();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return (
    <div className="bg-kitchen-ledger min-h-[calc(100vh-8rem)] px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-col gap-3 border-b border-[#1f5135]/15 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#e8732a]">
              <Flame className="h-3.5 w-3.5" />
              <span>Live Kitchen Tracker</span>
            </div>
            <h1 className="mt-1 font-serif text-3xl font-bold text-[#1f5135]">
              My Orders
            </h1>
            <p className="mt-1 text-sm text-[#4c5d52]">
              Status updates appear here automatically as Mama Funmi moves your
              ticket across the kitchen pass.
            </p>
          </div>
          <Button asChild variant="default" size="sm">
            <Link href="/">Order More Dishes</Link>
          </Button>
        </div>

        {orders.length === 0 ? (
          <Card className="p-10 text-center">
            <ReceiptText className="mx-auto h-10 w-10 text-[#1f5135]/35" />
            <h2 className="mt-3 font-serif text-xl font-bold text-[#1f5135]">
              No orders yet
            </h2>
            <p className="mt-1 text-sm text-[#4c5d52]">
              Head back to the daily menu ledger to place your first Peckham
              order.
            </p>
            <Button asChild variant="accent" className="mt-5">
              <Link href="/">Browse Live Menu</Link>
            </Button>
          </Card>
        ) : (
          <div className="space-y-5">
            {orders.map((order) => {
              const currentStepIndex = ORDER_STATUS_FLOW.indexOf(order.status);
              return (
                <Card
                  key={order.id}
                  className="overflow-hidden border-[#1f5135]/20"
                >
                  <CardHeader className="flex flex-col gap-3 border-b border-[#e2d1b7] bg-[#fff6e9]/70 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-serif text-xl font-bold text-[#1f5135] tabular-nums">
                          {formatTicketCode(order.id)}
                        </span>
                        <Badge
                          variant={
                            order.payment_status === "paid" ? "paid" : "muted"
                          }
                        >
                          {order.payment_status === "paid"
                            ? "Paid"
                            : "Payment Pending"}
                        </Badge>
                        <Badge variant="accent">{order.status}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#4c5d52]">
                        Placed {formatOrderTime(order.created_at)}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <span className="text-[11px] uppercase tracking-wider text-[#4c5d52]">
                        Order Total
                      </span>
                      <p className="font-serif text-2xl font-bold text-[#1f5135] tabular-nums">
                        {formatGbp(order.total_amount)}
                      </p>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-5 pt-5">
                    {/* 4-Step Live Progress Stepper */}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {ORDER_STATUS_FLOW.map((step, index) => {
                        const meta = STATUS_META[step];
                        const Icon = meta.icon;
                        const reached = index <= currentStepIndex;
                        const isCurrent = index === currentStepIndex;

                        return (
                          <div
                            key={step}
                            className={cn(
                              "rounded-lg border p-3 transition-colors",
                              isCurrent
                                ? "border-[#e8732a] bg-[#e8732a]/10"
                                : reached
                                ? "border-[#1f5135]/30 bg-[#1f5135]/5"
                                : "border-[#e2d1b7] bg-[#fffdf8] opacity-55"
                            )}
                          >
                            <div className="flex items-center gap-1.5">
                              <Icon
                                className={cn(
                                  "h-4 w-4",
                                  isCurrent
                                    ? "text-[#e8732a]"
                                    : reached
                                    ? "text-[#1f5135]"
                                    : "text-[#4c5d52]"
                                )}
                              />
                              <span
                                className={cn(
                                  "text-xs font-bold uppercase tracking-wider",
                                  isCurrent
                                    ? "text-[#c95a16]"
                                    : reached
                                    ? "text-[#1f5135]"
                                    : "text-[#4c5d52]"
                                )}
                              >
                                {meta.label}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] leading-snug text-[#4c5d52]">
                              {meta.description}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Itemised Dishes */}
                    <div className="rounded-lg border border-[#e2d1b7] bg-[#fff6e9]/45 p-3.5">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#4c5d52]">
                        Docket Items
                      </p>
                      <ul className="divide-y divide-[#e2d1b7]/70 text-sm">
                        {order.order_items.map((line) => (
                          <li
                            key={line.id}
                            className="flex items-center justify-between py-1.5 first:pt-0 last:pb-0"
                          >
                            <span className="text-[#16241c]">
                              <span className="mr-2 font-bold text-[#1f5135] tabular-nums">
                                {line.quantity}×
                              </span>
                              {line.menu_items?.name ?? "Menu item"}
                            </span>
                            <span className="font-medium text-[#16241c] tabular-nums">
                              {formatGbp(
                                Number(line.unit_price) * line.quantity
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
