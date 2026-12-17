"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Edit3,
  Flame,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { MENU_CATEGORIES, ORDER_STATUS_FLOW } from "@/lib/constants";
import {
  formatGbp,
  formatOrderTime,
  formatTicketCode,
} from "@/lib/formatters";
import type {
  MenuCategory,
  MenuItem,
  OrderStatus,
  OrderWithDetails,
} from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface AdminClientProps {
  adminName: string;
  initialOrders: OrderWithDetails[];
  initialMenuItems: MenuItem[];
  pendingCheckoutCount: number;
}

interface DishFormState {
  id?: string;
  name: string;
  category: MenuCategory;
  description: string;
  price: string;
  is_evening_only: boolean;
  is_sold_out: boolean;
  image_url: string;
}

const EMPTY_DISH_FORM: DishFormState = {
  name: "",
  category: "Mains",
  description: "",
  price: "12.00",
  is_evening_only: false,
  is_sold_out: false,
  image_url: "",
};

const NEXT_STATUS: Partial<
  Record<OrderStatus, { next: OrderStatus; label: string }>
> = {
  New: { next: "Preparing", label: "Start Preparing" },
  Preparing: { next: "Ready", label: "Mark Ready" },
  Ready: { next: "Delivered", label: "Mark Delivered" },
};

export function AdminClient({
  adminName,
  initialOrders,
  initialMenuItems,
  pendingCheckoutCount,
}: AdminClientProps) {
  const [activeTab, setActiveTab] = useState<"orders" | "menu">("orders");
  const [orders, setOrders] = useState<OrderWithDetails[]>(initialOrders);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(initialMenuItems);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "All">("All");
  const [menuSearch, setMenuSearch] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [busyDishId, setBusyDishId] = useState<string | null>(null);

  const [dishDialogOpen, setDishDialogOpen] = useState(false);
  const [dishForm, setDishForm] = useState<DishFormState>(EMPTY_DISH_FORM);
  const [savingDish, setSavingDish] = useState(false);

  // Realtime sync for incoming paid orders & menu edits
  useEffect(() => {
    const supabase = createClient();

    async function refreshPaidOrders() {
      const { data } = await supabase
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

    const ordersChannel = supabase
      .channel("admin-paid-orders")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => {
          void refreshPaidOrders();
        }
      )
      .subscribe();

    const menuChannel = supabase
      .channel("admin-menu-items")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "menu_items" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const added = payload.new as MenuItem;
            setMenuItems((prev) =>
              prev.some((m) => m.id === added.id) ? prev : [...prev, added]
            );
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as MenuItem;
            setMenuItems((prev) =>
              prev.map((m) => (m.id === updated.id ? updated : m))
            );
          } else if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string })?.id;
            if (deletedId) {
              setMenuItems((prev) => prev.filter((m) => m.id !== deletedId));
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(menuChannel);
    };
  }, []);

  const filteredOrders = useMemo(() => {
    if (statusFilter === "All") return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const filteredMenu = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    if (!q) return menuItems;
    return menuItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [menuItems, menuSearch]);

  const orderCounts = useMemo(() => {
    const counts: Record<OrderStatus, number> = {
      New: 0,
      Preparing: 0,
      Ready: 0,
      Delivered: 0,
    };
    for (const order of orders) {
      counts[order.status] = (counts[order.status] ?? 0) + 1;
    }
    return counts;
  }, [orders]);

  const soldOutCount = useMemo(
    () => menuItems.filter((m) => m.is_sold_out).length,
    [menuItems]
  );

  async function updateOrderStatus(orderId: string, nextStatus: OrderStatus) {
    setActionError(null);
    setBusyOrderId(orderId);
    const previous = orders;

    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o))
    );

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("orders")
        .update({ status: nextStatus })
        .eq("id", orderId);

      if (error) {
        setOrders(previous);
        setActionError(`Could not update order status: ${error.message}`);
      }
    } catch {
      setOrders(previous);
      setActionError("Network error while updating order status.");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function toggleSoldOut(item: MenuItem) {
    setActionError(null);
    setBusyDishId(item.id);
    const nextValue = !item.is_sold_out;

    setMenuItems((prev) =>
      prev.map((m) => (m.id === item.id ? { ...m, is_sold_out: nextValue } : m))
    );

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("menu_items")
        .update({ is_sold_out: nextValue })
        .eq("id", item.id);

      if (error) {
        setMenuItems((prev) =>
          prev.map((m) =>
            m.id === item.id ? { ...m, is_sold_out: item.is_sold_out } : m
          )
        );
        setActionError(`Could not update dish availability: ${error.message}`);
      }
    } catch {
      setMenuItems((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, is_sold_out: item.is_sold_out } : m
        )
      );
      setActionError("Network error while updating dish availability.");
    } finally {
      setBusyDishId(null);
    }
  }

  function openNewDishDialog() {
    setDishForm(EMPTY_DISH_FORM);
    setDishDialogOpen(true);
  }

  function openEditDishDialog(item: MenuItem) {
    setDishForm({
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description,
      price: Number(item.price).toFixed(2),
      is_evening_only: item.is_evening_only,
      is_sold_out: item.is_sold_out,
      image_url: item.image_url ?? "",
    });
    setDishDialogOpen(true);
  }

  async function handleSaveDish(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);

    const parsedPrice = Number.parseFloat(dishForm.price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setActionError("Please enter a valid non-negative GBP price.");
      return;
    }

    if (!dishForm.name.trim()) {
      setActionError("Dish name is required.");
      return;
    }

    const trimmedImageUrl = dishForm.image_url.trim();
    if (trimmedImageUrl) {
      try {
        const parsedUrl = new URL(trimmedImageUrl);
        if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
          setActionError("Image URL must use http:// or https://.");
          return;
        }
      } catch {
        setActionError("Please enter a valid image URL.");
        return;
      }
    }

    setSavingDish(true);
    try {
      const supabase = createClient();
      const payload = {
        name: dishForm.name.trim(),
        category: dishForm.category,
        description: dishForm.description.trim(),
        price: Number(parsedPrice.toFixed(2)),
        is_evening_only: dishForm.is_evening_only,
        is_sold_out: dishForm.is_sold_out,
        image_url: trimmedImageUrl || null,
      };

      if (dishForm.id) {
        const { data, error } = await supabase
          .from("menu_items")
          .update(payload)
          .eq("id", dishForm.id)
          .select("*")
          .single();

        if (error) {
          setActionError(`Could not update dish: ${error.message}`);
          return;
        }
        if (data) {
          setMenuItems((prev) =>
            prev.map((m) => (m.id === data.id ? (data as MenuItem) : m))
          );
        }
      } else {
        const { data, error } = await supabase
          .from("menu_items")
          .insert(payload)
          .select("*")
          .single();

        if (error) {
          setActionError(`Could not add dish: ${error.message}`);
          return;
        }
        if (data) {
          setMenuItems((prev) => [...prev, data as MenuItem]);
        }
      }

      setDishDialogOpen(false);
    } catch {
      setActionError("Unexpected error saving dish.");
    } finally {
      setSavingDish(false);
    }
  }

  return (
    <div className="bg-kitchen-ledger min-h-[calc(100vh-8rem)] pb-14">
      {/* Mama Funmi Command Header */}
      <section className="border-b border-[#1f5135]/20 bg-[#1f5135] text-[#fff6e9]">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-7 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#fff6e9]/20 bg-[#153924] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e8732a]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin Kitchen Pass · {adminName}</span>
            </div>
            <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl">
              Mama Funmi&apos;s Kitchen Command
            </h1>
            <p className="text-sm text-[#fff6e9]/85">
              Manage incoming paid orders in real time, advance tickets across
              the pass, and toggle sold-out pots immediately.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:flex sm:gap-3">
            <div className="rounded-lg border border-[#fff6e9]/20 bg-[#153924] px-3.5 py-2.5">
              <span className="block text-[10px] uppercase tracking-wider text-[#fff6e9]/70">
                New Paid
              </span>
              <span className="font-serif text-2xl font-bold text-[#e8732a] tabular-nums">
                {orderCounts.New}
              </span>
            </div>
            <div className="rounded-lg border border-[#fff6e9]/20 bg-[#153924] px-3.5 py-2.5">
              <span className="block text-[10px] uppercase tracking-wider text-[#fff6e9]/70">
                In Prep / Ready
              </span>
              <span className="font-serif text-2xl font-bold text-[#fff6e9] tabular-nums">
                {orderCounts.Preparing + orderCounts.Ready}
              </span>
            </div>
            <div className="rounded-lg border border-[#fff6e9]/20 bg-[#153924] px-3.5 py-2.5">
              <span className="block text-[10px] uppercase tracking-wider text-[#fff6e9]/70">
                Sold Out
              </span>
              <span className="font-serif text-2xl font-bold text-[#fff6e9] tabular-nums">
                {soldOutCount}
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 space-y-6">
        {/* Primary Tab Switcher */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-xl border border-[#e2d1b7] bg-[#fffdf8] p-1">
            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer",
                activeTab === "orders"
                  ? "bg-[#1f5135] text-[#fff6e9]"
                  : "text-[#4c5d52] hover:text-[#1f5135]"
              )}
            >
              <Flame className="h-4 w-4 text-[#e8732a]" />
              <span>Paid Orders Queue ({orders.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("menu")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer",
                activeTab === "menu"
                  ? "bg-[#1f5135] text-[#fff6e9]"
                  : "text-[#4c5d52] hover:text-[#1f5135]"
              )}
            >
              <UtensilsCrossed className="h-4 w-4" />
              <span>Menu &amp; Sold-Out Control ({menuItems.length})</span>
            </button>
          </div>

          {pendingCheckoutCount > 0 && (
            <p className="text-xs text-[#4c5d52]">
              {pendingCheckoutCount} unpaid checkout session
              {pendingCheckoutCount === 1 ? "" : "s"} awaiting Stripe webhook
              (hidden from kitchen queue).
            </p>
          )}
        </div>

        {actionError && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
            {actionError}
          </div>
        )}

        {activeTab === "orders" ? (
          <div className="space-y-5">
            {/* Status Filter Pills */}
            <div className="flex flex-wrap gap-2">
              {(["All", ...ORDER_STATUS_FLOW] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer tabular-nums",
                    statusFilter === status
                      ? "border-[#1f5135] bg-[#1f5135] text-[#fff6e9]"
                      : "border-[#e2d1b7] bg-[#fffdf8] text-[#4c5d52] hover:border-[#1f5135]/40"
                  )}
                >
                  {status}{" "}
                  {status === "All"
                    ? `(${orders.length})`
                    : `(${orderCounts[status]})`}
                </button>
              ))}
            </div>

            {filteredOrders.length === 0 ? (
              <Card className="p-10 text-center">
                <ChefHat className="mx-auto h-10 w-10 text-[#1f5135]/35" />
                <p className="mt-3 font-serif text-xl font-bold text-[#1f5135]">
                  No paid orders in this queue
                </p>
                <p className="mt-1 text-sm text-[#4c5d52]">
                  New orders appear here automatically as soon as Stripe confirms
                  payment.
                </p>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredOrders.map((order) => {
                  const nextAction = NEXT_STATUS[order.status];
                  const isBusy = busyOrderId === order.id;

                  return (
                    <Card
                      key={order.id}
                      className={cn(
                        "flex flex-col justify-between border-[#1f5135]/20",
                        order.status === "New" && "ring-2 ring-[#e8732a]/40"
                      )}
                    >
                      <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-[#e2d1b7] bg-[#fff6e9]/65 pb-3.5">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-serif text-xl font-bold text-[#1f5135] tabular-nums">
                              {formatTicketCode(order.id)}
                            </span>
                            <Badge variant="paid">Paid</Badge>
                            <Badge
                              variant={
                                order.status === "New"
                                  ? "accent"
                                  : order.status === "Delivered"
                                  ? "muted"
                                  : "default"
                              }
                            >
                              {order.status}
                            </Badge>
                          </div>
                          <p className="mt-1 text-xs font-medium text-[#16241c]">
                            {order.profiles?.full_name || "Customer"}{" "}
                            <span className="text-[#4c5d52]">
                              ({order.profiles?.email ?? "No email"})
                            </span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#4c5d52]">
                            {formatOrderTime(order.created_at)}
                          </p>
                        </div>

                        <span className="font-serif text-2xl font-bold text-[#1f5135] tabular-nums">
                          {formatGbp(order.total_amount)}
                        </span>
                      </CardHeader>

                      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-4">
                        <ul className="divide-y divide-[#e2d1b7]/70 text-sm">
                          {order.order_items.map((line) => (
                            <li
                              key={line.id}
                              className="flex items-center justify-between py-1.5 first:pt-0 last:pb-0"
                            >
                              <span>
                                <strong className="mr-1.5 text-[#1f5135] tabular-nums">
                                  {line.quantity}×
                                </strong>
                                {line.menu_items?.name ?? "Dish"}
                              </span>
                              <span className="text-xs font-medium text-[#4c5d52] tabular-nums">
                                {formatGbp(
                                  Number(line.unit_price) * line.quantity
                                )}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#e2d1b7] pt-3">
                          <select
                            aria-label={`Change status for ${formatTicketCode(
                              order.id
                            )}`}
                            value={order.status}
                            disabled={isBusy}
                            onChange={(e) =>
                              void updateOrderStatus(
                                order.id,
                                e.target.value as OrderStatus
                              )
                            }
                            className="h-9 rounded-md border border-[#e2d1b7] bg-[#fffdf8] px-2.5 text-xs font-semibold text-[#1f5135] focus:outline-none focus:ring-2 focus:ring-[#e8732a]"
                          >
                            {ORDER_STATUS_FLOW.map((st) => (
                              <option key={st} value={st}>
                                Status: {st}
                              </option>
                            ))}
                          </select>

                          {nextAction ? (
                            <Button
                              type="button"
                              variant="accent"
                              size="sm"
                              disabled={isBusy}
                              onClick={() =>
                                void updateOrderStatus(
                                  order.id,
                                  nextAction.next
                                )
                              }
                            >
                              {order.status === "New" && (
                                <ChefHat className="h-3.5 w-3.5" />
                              )}
                              {order.status === "Preparing" && (
                                <PackageCheck className="h-3.5 w-3.5" />
                              )}
                              {order.status === "Ready" && (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              {nextAction.label}
                            </Button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1f5135]">
                              <CheckCircle2 className="h-4 w-4" />
                              Completed
                            </span>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 rounded-xl border border-[#e2d1b7] bg-[#fffdf8] p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#4c5d52]" />
                <Input
                  type="search"
                  placeholder="Filter dishes by name or category..."
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  className="h-9 pl-8 text-xs"
                />
              </div>

              <Button
                type="button"
                variant="accent"
                size="sm"
                onClick={openNewDishDialog}
              >
                <Plus className="h-4 w-4" />
                Add New Dish
              </Button>
            </div>

            <div className="grid gap-3.5 md:grid-cols-2">
              {filteredMenu.map((item) => {
                const isBusy = busyDishId === item.id;
                return (
                  <Card
                    key={item.id}
                    className={cn(
                      "flex items-center justify-between gap-4 p-4",
                      item.is_sold_out && "bg-[#f5e9d6]/50"
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-serif text-lg font-bold text-[#1f5135] truncate">
                          {item.name}
                        </h3>
                        <Badge variant="muted">{item.category}</Badge>
                        {item.is_evening_only && (
                          <Badge variant="outline">
                            <Clock className="h-2.5 w-2.5" />
                            Evenings
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm font-bold text-[#16241c] tabular-nums">
                        {formatGbp(item.price)}
                      </p>
                      <p className="line-clamp-1 text-xs text-[#4c5d52]">
                        {item.description || "No description"}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant={item.is_sold_out ? "destructive" : "default"}
                        disabled={isBusy}
                        onClick={() => void toggleSoldOut(item)}
                        className="h-8 text-xs"
                      >
                        {item.is_sold_out ? "Sold Out (Tap to Restock)" : "In Stock · Mark Sold Out"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openEditDishDialog(item)}
                        className="h-8 gap-1 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Edit Details
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Dish Modal */}
      <Dialog open={dishDialogOpen} onOpenChange={setDishDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dishForm.id ? "Edit Dish" : "Add New Dish to Menu"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveDish} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="dish-name">Dish Name</Label>
              <Input
                id="dish-name"
                required
                value={dishForm.name}
                onChange={(e) =>
                  setDishForm((f) => ({ ...f, name: e.target.value }))
                }
                placeholder="e.g. Peppered Snail & Plantain"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="dish-category">Category</Label>
                <select
                  id="dish-category"
                  value={dishForm.category}
                  onChange={(e) =>
                    setDishForm((f) => ({
                      ...f,
                      category: e.target.value as MenuCategory,
                    }))
                  }
                  className="flex h-10 w-full rounded-md border border-[#e2d1b7] bg-[#fffdf8] px-3 py-2 text-sm text-[#16241c] focus:outline-none focus:ring-2 focus:ring-[#e8732a]"
                >
                  {MENU_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dish-price">Price (GBP £)</Label>
                <Input
                  id="dish-price"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={dishForm.price}
                  onChange={(e) =>
                    setDishForm((f) => ({ ...f, price: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dish-description">Description</Label>
              <Textarea
                id="dish-description"
                value={dishForm.description}
                onChange={(e) =>
                  setDishForm((f) => ({ ...f, description: e.target.value }))
                }
                placeholder="Describe ingredients, spice level, and sides..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dish-image">Image URL (optional)</Label>
              <Input
                id="dish-image"
                type="url"
                value={dishForm.image_url}
                onChange={(e) =>
                  setDishForm((f) => ({ ...f, image_url: e.target.value }))
                }
                placeholder="https://images.unsplash.com/..."
              />
            </div>

            <div className="flex flex-wrap gap-5 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-[#16241c] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishForm.is_evening_only}
                  onChange={(e) =>
                    setDishForm((f) => ({
                      ...f,
                      is_evening_only: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#1f5135]"
                />
                Evening Grill / Evenings Only
              </label>

              <label className="flex items-center gap-2 text-xs font-medium text-[#16241c] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishForm.is_sold_out}
                  onChange={(e) =>
                    setDishForm((f) => ({
                      ...f,
                      is_sold_out: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#e8732a]"
                />
                Mark Sold Out
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDishDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="accent" disabled={savingDish}>
                {savingDish
                  ? "Saving..."
                  : dishForm.id
                  ? "Save Dish Changes"
                  : "Create Dish"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
