"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  CreditCard,
  Flame,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { MENU_CATEGORIES } from "@/lib/constants";
import { formatGbp } from "@/lib/formatters";
import type { MenuCategory, MenuItem } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface StorefrontClientProps {
  initialMenuItems: MenuItem[];
  isAuthenticated: boolean;
  userEmail: string | null;
  canceledCheckout: boolean;
  adminUnauthorized: boolean;
}

type CartMap = Record<string, number>;

const CART_STORAGE_KEY = "ewa-ember-cart-v1";
const CART_CHANGE_EVENT = "ewa-ember-cart-change";

function parseCartJson(raw: string): CartMap {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return {};
    const sanitized: CartMap = {};
    for (const [id, qty] of Object.entries(parsed)) {
      if (typeof qty === "number" && Number.isInteger(qty) && qty > 0) {
        sanitized[id] = Math.min(qty, 25);
      }
    }
    return sanitized;
  } catch {
    return {};
  }
}

function getCartSnapshotString(): string {
  try {
    return window.localStorage.getItem(CART_STORAGE_KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

function getServerCartSnapshotString(): string {
  return "{}";
}

function subscribeCart(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(CART_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CART_CHANGE_EVENT, callback);
  };
}

function writeCartStore(updater: (prev: CartMap) => CartMap) {
  try {
    const current = parseCartJson(getCartSnapshotString());
    const next = updater(current);
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CART_CHANGE_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function StorefrontClient({
  initialMenuItems,
  isAuthenticated,
  userEmail,
  canceledCheckout,
  adminUnauthorized,
}: StorefrontClientProps) {
  const router = useRouter();
  const [menuItems, setMenuItems] = useState<MenuItem[]>(initialMenuItems);
  const [selectedCategory, setSelectedCategory] = useState<
    MenuCategory | "All"
  >("All");
  const [searchQuery, setSearchQuery] = useState("");
  const cartRaw = useSyncExternalStore(
    subscribeCart,
    getCartSnapshotString,
    getServerCartSnapshotString
  );
  const cart = useMemo(() => parseCartJson(cartRaw), [cartRaw]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Subscribe to live menu_items updates (price edits, sold-out toggles, new dishes)
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("live-menu-items")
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
      supabase.removeChannel(channel);
    };
  }, []);

  const itemById = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const item of menuItems) {
      map.set(item.id, item);
    }
    return map;
  }, [menuItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (selectedCategory !== "All" && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [menuItems, selectedCategory, searchQuery]);

  const groupedItems = useMemo(() => {
    const groups: Array<{ category: MenuCategory; items: MenuItem[] }> = [];
    for (const category of MENU_CATEGORIES) {
      const items = filteredItems.filter((i) => i.category === category);
      if (items.length > 0) {
        groups.push({ category, items });
      }
    }
    return groups;
  }, [filteredItems]);

  const cartLines = useMemo(() => {
    return Object.entries(cart)
      .map(([menuItemId, quantity]) => {
        const item = itemById.get(menuItemId);
        if (!item) return null;
        return { item, quantity };
      })
      .filter((entry): entry is { item: MenuItem; quantity: number } =>
        Boolean(entry)
      );
  }, [cart, itemById]);

  const soldOutInCart = useMemo(
    () => cartLines.filter((line) => line.item.is_sold_out),
    [cartLines]
  );

  const totalCount = useMemo(
    () => cartLines.reduce((sum, line) => sum + line.quantity, 0),
    [cartLines]
  );

  const subtotal = useMemo(
    () =>
      cartLines.reduce(
        (sum, line) => sum + Number(line.item.price) * line.quantity,
        0
      ),
    [cartLines]
  );

  const availableDishCount = useMemo(
    () => menuItems.filter((m) => !m.is_sold_out).length,
    [menuItems]
  );

  function addItem(item: MenuItem) {
    if (item.is_sold_out) return;
    setCheckoutError(null);
    writeCartStore((prev) => ({
      ...prev,
      [item.id]: Math.min((prev[item.id] ?? 0) + 1, 25),
    }));
  }

  function decrementItem(itemId: string) {
    setCheckoutError(null);
    writeCartStore((prev) => {
      const current = prev[itemId] ?? 0;
      if (current <= 1) {
        const next = { ...prev };
        delete next[itemId];
        return next;
      }
      return { ...prev, [itemId]: current - 1 };
    });
  }

  function removeItem(itemId: string) {
    setCheckoutError(null);
    writeCartStore((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
  }

  function removeSoldOutFromCart() {
    setCheckoutError(null);
    writeCartStore((prev) => {
      const next: CartMap = {};
      for (const [id, qty] of Object.entries(prev)) {
        const item = itemById.get(id);
        if (item && !item.is_sold_out) {
          next[id] = qty;
        }
      }
      return next;
    });
  }

  async function handleCheckout() {
    setCheckoutError(null);

    if (!isAuthenticated) {
      router.push("/login?next=/");
      return;
    }

    if (cartLines.length === 0) return;

    if (soldOutInCart.length > 0) {
      setCheckoutError(
        "Remove sold-out dishes from your docket before checking out."
      );
      return;
    }

    setCheckoutLoading(true);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cartLines.map((line) => ({
            menuItemId: line.item.id,
            quantity: line.quantity,
          })),
        }),
      });

      const payload = (await response.json()) as {
        url?: string;
        error?: string;
      };

      if (!response.ok || !payload.url) {
        setCheckoutError(
          payload.error || "Unable to start Stripe checkout. Please try again."
        );
        return;
      }

      window.location.href = payload.url;
    } catch {
      setCheckoutError("Network error starting checkout. Please try again.");
    } finally {
      setCheckoutLoading(false);
    }
  }

  const docketContent = (
    <div className="flex flex-col rounded-xl border border-[#1f5135]/20 bg-[#fffdf8] shadow-sm">
      <div className="flex items-center justify-between border-b border-dashed border-[#e2d1b7] bg-[#1f5135] px-5 py-4 text-[#fff6e9] rounded-t-xl">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e8732a]">
            Peckham Kitchen Pass
          </p>
          <h2 className="font-serif text-xl font-bold">Order Docket</h2>
        </div>
        <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-[#e8732a] px-2.5 text-xs font-bold text-white tabular-nums">
          {totalCount}
        </span>
      </div>

      <div className="p-5 space-y-4">
        {soldOutInCart.length > 0 && (
          <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <div className="space-y-1.5">
                <p className="font-semibold">
                  {soldOutInCart.length} dish
                  {soldOutInCart.length > 1 ? "es" : ""} in your docket just
                  sold out:
                </p>
                <p className="text-red-800">
                  {soldOutInCart.map((s) => s.item.name).join(", ")}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={removeSoldOutFromCart}
                  className="h-7 text-xs"
                >
                  Remove Sold-Out Dishes
                </Button>
              </div>
            </div>
          </div>
        )}

        {cartLines.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <UtensilsCrossed className="mx-auto h-8 w-8 text-[#1f5135]/35" />
            <p className="font-serif text-base font-semibold text-[#1f5135]">
              Your docket is empty
            </p>
            <p className="text-xs text-[#4c5d52]">
              Select freshly cooked dishes from the menu ledger to start your
              order.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#e2d1b7]/80 max-h-[360px] overflow-y-auto pr-1">
            {cartLines.map(({ item, quantity }) => (
              <li
                key={item.id}
                className={cn(
                  "flex items-start justify-between gap-3 py-3 first:pt-0",
                  item.is_sold_out && "opacity-60"
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#16241c] leading-snug">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[#4c5d52] tabular-nums">
                    {formatGbp(item.price)} each
                    {item.is_sold_out && (
                      <span className="ml-2 font-semibold text-red-700">
                        · Sold Out
                      </span>
                    )}
                  </p>
                  <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#e2d1b7] bg-[#fff6e9] p-0.5">
                    <button
                      type="button"
                      onClick={() => decrementItem(item.id)}
                      aria-label={`Decrease quantity of ${item.name}`}
                      className="flex h-6 w-6 items-center justify-center rounded hover:bg-[#e2d1b7]/50 text-[#1f5135] cursor-pointer"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center text-xs font-semibold tabular-nums">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      disabled={item.is_sold_out}
                      onClick={() => addItem(item)}
                      aria-label={`Increase quantity of ${item.name}`}
                      className="flex h-6 w-6 items-center justify-center rounded hover:bg-[#e2d1b7]/50 text-[#1f5135] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <span className="text-sm font-bold text-[#1f5135] tabular-nums">
                    {formatGbp(Number(item.price) * quantity)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="text-[#4c5d52] hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-dashed border-[#e2d1b7] pt-4 space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[#4c5d52]">Kitchen Subtotal</span>
            <span className="font-serif text-xl font-bold text-[#1f5135] tabular-nums">
              {formatGbp(subtotal)}
            </span>
          </div>

          {checkoutError && (
            <div className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900">
              {checkoutError}
            </div>
          )}

          {isAuthenticated ? (
            <Button
              type="button"
              variant="accent"
              size="lg"
              disabled={
                cartLines.length === 0 ||
                soldOutInCart.length > 0 ||
                checkoutLoading
              }
              onClick={handleCheckout}
              className="w-full"
            >
              <CreditCard className="h-4 w-4" />
              {checkoutLoading
                ? "Preparing Stripe Checkout..."
                : "Pay via Stripe (Test Mode)"}
            </Button>
          ) : (
            <Button asChild variant="default" size="lg" className="w-full">
              <Link href="/login?next=/">Sign In to Checkout</Link>
            </Button>
          )}

          <p className="text-center text-[11px] text-[#4c5d52]">
            {isAuthenticated
              ? `Ordering as ${userEmail}. Stripe Test Mode — no real payment.`
              : "Sign in or create a free customer account to complete checkout."}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="bg-kitchen-ledger min-h-[calc(100vh-8rem)] pb-24 lg:pb-12">
      {/* Compact Peckham Kitchen Pass Header Strip */}
      <section className="border-b border-[#1f5135]/15 bg-[#1f5135] text-[#fff6e9]">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#fff6e9]/20 bg-[#153924] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e8732a]">
              <Flame className="h-3.5 w-3.5" />
              <span>Live Kitchen Pass · Peckham SE15</span>
            </div>
            <h1 className="font-serif text-3xl font-bold tracking-tight sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
              Mama Funmi&apos;s Daily Ledger
            </h1>
            <p className="text-sm text-[#fff6e9]/85 sm:text-base">
              Cooked fresh on Rye Lane. Select your dishes below—sold-out pots
              update live from the kitchen pass so you only pay for what&apos;s
              on the stove.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="rounded-lg border border-[#fff6e9]/20 bg-[#153924] px-4 py-2.5">
              <span className="block text-[10px] uppercase tracking-wider text-[#fff6e9]/70">
                Available Today
              </span>
              <span className="font-serif text-lg font-bold text-[#fff6e9] tabular-nums">
                {availableDishCount} / {menuItems.length} Dishes
              </span>
            </div>
            {isAuthenticated && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-[#fff6e9]/30 bg-transparent text-[#fff6e9] hover:bg-[#fff6e9]/10 hover:text-white"
              >
                <Link href="/orders">Track My Orders</Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        {canceledCheckout && (
          <div className="mb-6 rounded-lg border border-[#e8732a]/40 bg-[#fffdf8] px-4 py-3 text-sm text-[#16241c]">
            Checkout was canceled—your docket items are still saved below.
          </div>
        )}

        {adminUnauthorized && (
          <div className="mb-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            The Kitchen Admin dashboard is restricted to Mama Funmi&apos;s admin
            account.
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[1fr_370px] lg:items-start">
          {/* Left Pane: Filter Rail & Live Menu Ledger */}
          <div className="space-y-6">
            <div className="flex flex-col gap-3 rounded-xl border border-[#e2d1b7] bg-[#fffdf8] p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5">
                {(["All", ...MENU_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      selectedCategory === cat
                        ? "bg-[#1f5135] text-[#fff6e9]"
                        : "bg-[#f5e9d6]/70 text-[#4c5d52] hover:bg-[#f5e9d6] hover:text-[#1f5135]"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#4c5d52]" />
                <Input
                  type="search"
                  placeholder="Search jollof, suya, zobo..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-9 pl-8 text-xs"
                />
              </div>
            </div>

            {groupedItems.length === 0 ? (
              <div className="rounded-xl border border-[#e2d1b7] bg-[#fffdf8] p-10 text-center">
                <p className="font-serif text-lg font-semibold text-[#1f5135]">
                  No matching dishes found
                </p>
                <p className="mt-1 text-sm text-[#4c5d52]">
                  Try clearing your search or selecting another category.
                </p>
              </div>
            ) : (
              <div className="space-y-8">
                {groupedItems.map((group, idx) => (
                  <section key={group.category} className="space-y-3">
                    <div className="flex items-baseline justify-between border-b border-[#1f5135]/20 pb-2">
                      <h2 className="font-serif text-2xl font-bold text-[#1f5135]">
                        <span className="mr-2 font-sans text-xs font-semibold uppercase tracking-[0.2em] text-[#e8732a] tabular-nums">
                          0{idx + 1}
                        </span>
                        {group.category}
                      </h2>
                      <span className="text-xs font-medium text-[#4c5d52] tabular-nums">
                        {group.items.length} dish
                        {group.items.length === 1 ? "" : "es"}
                      </span>
                    </div>

                    <div className="grid gap-3.5 sm:grid-cols-2">
                      {group.items.map((item) => {
                        const qtyInCart = cart[item.id] ?? 0;
                        return (
                          <article
                            key={item.id}
                            className={cn(
                              "group relative flex gap-3.5 rounded-xl border bg-[#fffdf8] p-3.5 transition-all",
                              item.is_sold_out
                                ? "border-[#e2d1b7] bg-[#f5e9d6]/45 opacity-80"
                                : "border-[#e2d1b7] hover:border-[#1f5135]/40 hover:shadow-sm"
                            )}
                          >
                            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-[#e2d1b7] bg-[#f5e9d6]">
                              {item.image_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={item.image_url}
                                  alt={item.name}
                                  className={cn(
                                    "h-full w-full object-cover transition-transform duration-300",
                                    item.is_sold_out
                                      ? "grayscale opacity-60"
                                      : "group-hover:scale-105"
                                  )}
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-[#1f5135]/40">
                                  <UtensilsCrossed className="h-6 w-6" />
                                </div>
                              )}

                              {item.is_sold_out && (
                                <div className="absolute inset-0 flex items-center justify-center bg-[#16241c]/55 p-1">
                                  <span className="rounded bg-red-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                                    Sold Out
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <h3
                                    className={cn(
                                      "font-serif text-base font-bold leading-snug text-[#1f5135]",
                                      item.is_sold_out && "line-through"
                                    )}
                                  >
                                    {item.name}
                                  </h3>
                                  <span className="shrink-0 text-sm font-bold text-[#16241c] tabular-nums">
                                    {formatGbp(item.price)}
                                  </span>
                                </div>

                                <div className="mt-1 flex flex-wrap gap-1">
                                  {item.is_evening_only && (
                                    <Badge variant="muted" className="text-[10px]">
                                      <Clock className="h-2.5 w-2.5" />
                                      Evenings
                                    </Badge>
                                  )}
                                  {item.is_sold_out && (
                                    <Badge
                                      variant="soldOut"
                                      className="text-[10px]"
                                    >
                                      Sold Out
                                    </Badge>
                                  )}
                                </div>

                                {item.description && (
                                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#4c5d52]">
                                    {item.description}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center justify-end pt-1">
                                {item.is_sold_out ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled
                                    className="h-8 text-xs"
                                  >
                                    Unavailable
                                  </Button>
                                ) : qtyInCart > 0 ? (
                                  <div className="inline-flex items-center gap-1 rounded-md border border-[#1f5135]/25 bg-[#fff6e9] p-0.5">
                                    <button
                                      type="button"
                                      onClick={() => decrementItem(item.id)}
                                      className="flex h-7 w-7 items-center justify-center rounded text-[#1f5135] hover:bg-[#1f5135]/10 cursor-pointer"
                                      aria-label={`Remove one ${item.name}`}
                                    >
                                      <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="w-6 text-center text-xs font-bold text-[#1f5135] tabular-nums">
                                      {qtyInCart}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => addItem(item)}
                                      className="flex h-7 w-7 items-center justify-center rounded text-[#1f5135] hover:bg-[#1f5135]/10 cursor-pointer"
                                      aria-label={`Add one ${item.name}`}
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="default"
                                    onClick={() => addItem(item)}
                                    className="h-8 gap-1 text-xs"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    Add to Order
                                  </Button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>

          {/* Right Pane (Desktop Sticky Order Docket) */}
          <aside className="hidden lg:block lg:sticky lg:top-20">
            {docketContent}
          </aside>
        </div>
      </div>

      {/* Mobile Bottom Cart Bar & Drawer */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#1f5135]/20 bg-[#fffdf8]/95 p-3 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#4c5d52]">
              {totalCount} item{totalCount === 1 ? "" : "s"} in docket
            </p>
            <p className="font-serif text-lg font-bold text-[#1f5135] tabular-nums">
              {formatGbp(subtotal)}
            </p>
          </div>
          <Button
            type="button"
            variant="accent"
            onClick={() => setMobileCartOpen(true)}
            className="gap-2"
          >
            <ShoppingBag className="h-4 w-4" />
            View Order Docket
          </Button>
        </div>
      </div>

      {mobileCartOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-[#16241c]/60 backdrop-blur-xs lg:hidden">
          <div className="w-full max-h-[88vh] overflow-y-auto rounded-t-2xl bg-[#fff6e9] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#4c5d52]">
                Review &amp; Checkout
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMobileCartOpen(false)}
              >
                Close
              </Button>
            </div>
            {docketContent}
          </div>
        </div>
      )}
    </div>
  );
}
