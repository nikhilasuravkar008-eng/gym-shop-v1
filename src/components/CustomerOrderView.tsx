"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppNav } from "./AppNav";
import {
  formatOrderType,
  GOAL_LABELS,
  type GoalTag,
  type MenuItem,
  type Order,
  type OrderType,
  type PaymentMethod,
} from "@/lib/types";
import { playDing } from "@/lib/sound";

interface CartLine {
  item: MenuItem;
  quantity: number;
}

const GOAL_FILTERS: Array<{ key: "all" | GoalTag; label: string }> = [
  { key: "all", label: "All Goals" },
  { key: "high_protein", label: "High Protein" },
  { key: "fat_loss", label: "Fat Loss" },
  { key: "muscle_gain", label: "Muscle Gain" },
  { key: "balanced", label: "Balanced" },
];

export function CustomerOrderView() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [shopName, setShopName] = useState("IronBite Kitchen");
  const [loading, setLoading] = useState(true);
  const [goalFilter, setGoalFilter] = useState<"all" | GoalTag>("all");
  const [vegOnly, setVegOnly] = useState(false);

  const [cart, setCart] = useState<Record<number, CartLine>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderType, setOrderType] = useState<OrderType>("dine_in");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const prevKitchenStatus = useRef<string | null>(null);

  const loadMenuAndSettings = useCallback(async () => {
    try {
      const [menuRes, settingsRes] = await Promise.all([
        fetch("/api/menu?available=true", { cache: "no-store" }),
        fetch("/api/settings", { cache: "no-store" }),
      ]);
      if (menuRes.ok) {
        const data = await menuRes.json();
        setItems(data.items ?? []);
      }
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        if (data.settings?.shop_name) {
          setShopName(data.settings.shop_name);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMenuAndSettings();
  }, [loadMenuAndSettings]);

  // Restore active order from localStorage if customer refreshes
  useEffect(() => {
    const savedId = window.localStorage.getItem("gym_food_active_order_id");
    if (!savedId) return;
    fetch(`/api/orders/${savedId}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.order && data.order.kitchen_status !== "completed" && data.order.kitchen_status !== "cancelled") {
          prevKitchenStatus.current = data.order.kitchen_status;
      setActiveOrder(data.order);
        } else {
          window.localStorage.removeItem("gym_food_active_order_id");
        }
      })
      .catch(() => {});
  }, []);

  // Poll active order status every 3s
  useEffect(() => {
    if (!activeOrder) return;
    if (
      activeOrder.kitchen_status === "completed" ||
      activeOrder.kitchen_status === "cancelled"
    ) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${activeOrder.id}`, {
          cache: "no-store",
        });
        if (res.status === 404) {
          window.localStorage.removeItem("gym_food_active_order_id");
          setActiveOrder(null);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data.order) {
            if (
              prevKitchenStatus.current &&
              prevKitchenStatus.current !== "ready" &&
              data.order.kitchen_status === "ready"
            ) {
              playDing("ready");
            }
            prevKitchenStatus.current = data.order.kitchen_status;
            setActiveOrder(data.order);
          }
        }
      } catch {
        // ignore transient network errors
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [activeOrder]);

  function startNewOrder() {
    window.localStorage.removeItem("gym_food_active_order_id");
    setActiveOrder(null);
  }

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (goalFilter !== "all" && item.goal_tag !== goalFilter) return false;
      if (vegOnly && !item.is_veg) return false;
      return true;
    });
  }, [items, goalFilter, vegOnly]);

  const cartLines = useMemo(() => Object.values(cart), [cart]);

  const cartTotals = useMemo(() => {
    return cartLines.reduce(
      (acc, line) => {
        acc.count += line.quantity;
        acc.price += line.item.price * line.quantity;
        acc.calories += line.item.calories * line.quantity;
        acc.protein += line.item.protein_g * line.quantity;
        acc.carbs += line.item.carbs_g * line.quantity;
        acc.fats += line.item.fats_g * line.quantity;
        return acc;
      },
      { count: 0, price: 0, calories: 0, protein: 0, carbs: 0, fats: 0 }
    );
  }, [cartLines]);

  function updateQuantity(item: MenuItem, delta: number) {
    setCart((prev) => {
      const existing = prev[item.id];
      const nextQty = (existing?.quantity ?? 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      }
      return {
        ...prev,
        [item.id]: { item, quantity: nextQty },
      };
    });
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");

    if (!customerName.trim()) {
      setErrorMsg("Please enter your name so we can call your order.");
      return;
    }
    if (cartLines.length === 0) {
      setErrorMsg("Your cart is empty.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          order_type: orderType,
          payment_method: paymentMethod,
          notes: notes.trim(),
          items: cartLines.map((line) => ({
            menu_item_id: line.item.id,
            quantity: line.quantity,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Could not place order.");
        return;
      }

      prevKitchenStatus.current = data.order.kitchen_status;
      setActiveOrder(data.order);
      window.localStorage.setItem(
        "gym_food_active_order_id",
        String(data.order.id)
      );
      setCart({});
      setCheckoutOpen(false);
    } catch {
      setErrorMsg("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <AppNav shopName={shopName} />

      <main className="container">
        {activeOrder && (
          <section className="card" style={{ marginBottom: 20, borderColor: "#a7f3d0" }}>
            <div className="menu-card-top" style={{ flexWrap: "wrap" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="token-tag">Token #{activeOrder.token_number}</span>
                <div>
                  <div style={{ fontWeight: 700 }}>
                    {activeOrder.customer_name} • {formatOrderType(activeOrder.order_type)}
                  </div>
                  <div style={{ fontSize: "0.84rem", color: "var(--ink-muted)" }}>
                    ₹{activeOrder.total_price} • {activeOrder.total_protein_g}g Protein •{" "}
                    {activeOrder.total_calories} kcal
                  </div>
                </div>
              </div>

              <StatusBadge order={activeOrder} />
            </div>

            {activeOrder.payment_status === "pending" && (
              <div className="qr-box">
                <div style={{ fontWeight: 800, fontSize: "1.12rem", color: "var(--ink)" }}>
                  Pay ₹{activeOrder.total_price}{" "}
                  {activeOrder.payment_method === "cash" ? "in Cash" : "via UPI"} at the Counter
                </div>
                {activeOrder.payment_method === "cash" ? (
                  <p style={{ fontSize: "0.9rem", color: "var(--ink-muted)", marginTop: 8, maxWidth: 380 }}>
                    Give <strong>₹{activeOrder.total_price} cash</strong> and tell{" "}
                    <strong>Token #{activeOrder.token_number}</strong> to the cashier. This screen
                    updates automatically once confirmed!
                  </p>
                ) : (
                  <>
                    <p style={{ fontSize: "0.9rem", color: "var(--ink-muted)", marginTop: 8, maxWidth: 380 }}>
                      1. Open <strong>GPay, PhonePe, or Paytm</strong> on your phone and scan the{" "}
                      <strong>Shop QR</strong> at the counter.
                    </p>
                    <p style={{ fontSize: "0.9rem", color: "var(--ink-muted)", marginTop: 4, maxWidth: 380 }}>
                      2. Show <strong>Token #{activeOrder.token_number}</strong> to the cashier. This
                      screen updates automatically once confirmed!
                    </p>
                  </>
                )}
              </div>
            )}

            {activeOrder.payment_status === "paid" && (
              <div
                style={{
                  marginTop: 12,
                  padding: 12,
                  borderRadius: 10,
                  background: "var(--primary-soft)",
                  color: "var(--primary-hover)",
                  fontWeight: 600,
                  fontSize: "0.92rem",
                }}
              >
                {activeOrder.kitchen_status === "queued" &&
                  "Payment confirmed! Your order is in the kitchen queue."}
                {activeOrder.kitchen_status === "preparing" &&
                  "Payment confirmed! The kitchen is preparing your meal right now."}
                {activeOrder.kitchen_status === "ready" &&
                  `Order #${activeOrder.token_number} is READY! Please collect it from the counter.`}
                {activeOrder.kitchen_status === "completed" &&
                  "Order completed. Enjoy your meal!"}
              </div>
            )}

            {activeOrder.payment_status === "cancelled" && (
              <div className="alert-error" style={{ marginTop: 12, marginBottom: 0 }}>
                This order was cancelled. Please check with the counter if needed.
              </div>
            )}

            {(activeOrder.kitchen_status === "ready" ||
              activeOrder.kitchen_status === "completed" ||
              activeOrder.payment_status === "cancelled") && (
              <div style={{ marginTop: 12 }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={startNewOrder}>
                  Place Another Order
                </button>
              </div>
            )}
          </section>
        )}

        <div className="page-header">
          <div>
            <h1 className="page-title">Fuel Your Goal</h1>
            <p className="page-subtitle">
              Pick your meal by fitness goal &amp; exact macros. Scan &amp; pay at the counter.
            </p>
          </div>
          <button
            type="button"
            className={`chip ${vegOnly ? "active" : ""}`}
            onClick={() => setVegOnly((v) => !v)}
          >
            {vegOnly ? "✓ Veg Only" : "Veg Only"}
          </button>
        </div>

        <div className="chips" style={{ marginBottom: 20 }}>
          {GOAL_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`chip ${goalFilter === f.key ? "active" : ""}`}
              onClick={() => setGoalFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="card empty-state">Loading menu...</div>
        ) : filteredItems.length === 0 ? (
          <div className="card empty-state">
            No items match this filter right now. Try switching goals!
          </div>
        ) : (
          <div className="menu-grid">
            {filteredItems.map((item) => {
              const qty = cart[item.id]?.quantity ?? 0;
              const goalInfo = GOAL_LABELS[item.goal_tag] ?? GOAL_LABELS.high_protein;

              return (
                <article key={item.id} className="card menu-card">
                  <div>
                    {item.image_url && (
                      <div className="menu-photo-wrap">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.image_url} alt={item.name} className="menu-photo" />
                        {item.is_popular && <span className="popular-badge">★ Most Popular</span>}
                      </div>
                    )}

                    <div className="menu-card-top">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span
                          className={`diet-dot ${item.is_veg ? "veg" : "nonveg"}`}
                          title={item.is_veg ? "Vegetarian" : "Non-Vegetarian"}
                        />
                        <span style={{ fontSize: "0.78rem", color: "var(--ink-subtle)", fontWeight: 600 }}>
                          {item.category}
                        </span>
                      </div>
                      <div>
                        <span className="goal-pill">{goalInfo.label}</span>
                        {!item.image_url && item.is_popular && (
                          <span className="popular-inline">★ Popular</span>
                        )}
                      </div>
                    </div>

                    <h2 className="menu-title">{item.name}</h2>
                    {item.description && (
                      <p className="menu-desc">{item.description}</p>
                    )}

                    <div className="macro-grid">
                      <div>
                        <div className="macro-val protein">{item.protein_g}g</div>
                        <div className="macro-lbl">Protein</div>
                      </div>
                      <div>
                        <div className="macro-val">{item.calories}</div>
                        <div className="macro-lbl">kcal</div>
                      </div>
                      <div>
                        <div className="macro-val">{item.carbs_g}g</div>
                        <div className="macro-lbl">Carbs</div>
                      </div>
                      <div>
                        <div className="macro-val">{item.fats_g}g</div>
                        <div className="macro-lbl">Fats</div>
                      </div>
                    </div>
                  </div>

                  <div className="menu-footer">
                    <div>
                      <div className="price">₹{item.price}</div>
                      <div className="prep-time">~{item.prep_time_min} min prep</div>
                    </div>

                    {qty === 0 ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => updateQuantity(item, 1)}
                      >
                        + Add
                      </button>
                    ) : (
                      <div className="qty-control">
                        <button
                          type="button"
                          className="qty-btn"
                          onClick={() => updateQuantity(item, -1)}
                          aria-label={`Decrease ${item.name}`}
                        >
                          −
                        </button>
                        <span className="qty-num">{qty}</span>
                        <button
                          type="button"
                          className="qty-btn"
                          onClick={() => updateQuantity(item, 1)}
                          aria-label={`Increase ${item.name}`}
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {cartTotals.count > 0 && (
        <div className="sticky-cart-bar">
          <div>
            <div style={{ fontWeight: 800, fontSize: "1rem" }}>
              {cartTotals.count} {cartTotals.count === 1 ? "Item" : "Items"} • ₹{cartTotals.price}
            </div>
            <div className="cart-bar-macros">
              Total Macros: {cartTotals.protein.toFixed(1)}g Protein • {cartTotals.calories} kcal •{" "}
              {cartTotals.carbs.toFixed(1)}g Carbs • {cartTotals.fats.toFixed(1)}g Fats
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setCheckoutOpen(true)}
          >
            Review &amp; Pay →
          </button>
        </div>
      )}

      {checkoutOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h2 style={{ fontSize: "1.2rem", fontWeight: 800 }}>Your Order</h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setCheckoutOpen(false)}
              >
                Close
              </button>
            </div>

            <div style={{ marginBottom: 14 }}>
              {cartLines.map(({ item, quantity }) => (
                <div
                  key={item.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "8px 0",
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {item.name} × {quantity}
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--ink-subtle)" }}>
                      {(item.protein_g * quantity).toFixed(1)}g Protein •{" "}
                      {item.calories * quantity} kcal
                    </div>
                  </div>
                  <div style={{ fontWeight: 700 }}>₹{item.price * quantity}</div>
                </div>
              ))}

              <div
                style={{
                  marginTop: 10,
                  padding: 10,
                  borderRadius: 10,
                  background: "var(--primary-soft)",
                  display: "flex",
                  justifyContent: "space-between",
                  fontWeight: 700,
                  fontSize: "0.92rem",
                  color: "var(--primary-hover)",
                }}
              >
                <span>
                  Meal Total: {cartTotals.protein.toFixed(1)}g P • {cartTotals.calories} kcal
                </span>
                <span>₹{cartTotals.price}</span>
              </div>
            </div>

            {errorMsg && <div className="alert-error">{errorMsg}</div>}

            <form onSubmit={handlePlaceOrder}>
              <div className="form-group">
                <label className="form-label" htmlFor="cust-name">
                  Your Name *
                </label>
                <input
                  id="cust-name"
                  className="input"
                  type="text"
                  placeholder="e.g. Rahul"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="cust-phone">
                  Phone Number (Optional)
                </label>
                <input
                  id="cust-phone"
                  className="input"
                  type="tel"
                  placeholder="10-digit mobile (optional)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
              </div>

              <div className="form-group">
                <span className="form-label">Where will you eat?</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${orderType === "dine_in" ? "active" : ""}`}
                    onClick={() => setOrderType("dine_in")}
                  >
                    Eat Here
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${orderType === "takeaway" ? "active" : ""}`}
                    onClick={() => setOrderType("takeaway")}
                  >
                    Parcel (Take Home)
                  </button>
                </div>
              </div>

              <div className="form-group">
                <span className="form-label">Payment Method</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${paymentMethod === "upi" ? "active" : ""}`}
                    onClick={() => setPaymentMethod("upi")}
                  >
                    UPI at Counter
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${paymentMethod === "cash" ? "active" : ""}`}
                    onClick={() => setPaymentMethod("cash")}
                  >
                    Cash at Counter
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="cust-notes">
                  Kitchen Note (Optional)
                </label>
                <input
                  id="cust-notes"
                  className="input"
                  type="text"
                  placeholder="e.g. Less oil, no onion"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: "100%", marginTop: 6 }}
                disabled={submitting}
              >
                {submitting
                  ? "Booking Order..."
                  : `Book Order — Pay ₹${cartTotals.price} (${
                      paymentMethod === "cash" ? "Cash" : "UPI"
                    })`}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function StatusBadge({ order }: { order: Order }) {
  if (order.payment_status === "cancelled") {
    return <span className="badge badge-cancelled">Cancelled</span>;
  }
  if (order.payment_status === "pending") {
    return <span className="badge badge-pending">Pending Payment</span>;
  }
  if (order.kitchen_status === "queued") {
    return <span className="badge badge-queued">In Kitchen Queue</span>;
  }
  if (order.kitchen_status === "preparing") {
    return <span className="badge badge-preparing">Preparing</span>;
  }
  if (order.kitchen_status === "ready") {
    return <span className="badge badge-ready">Ready for Pickup</span>;
  }
  return <span className="badge badge-paid">Completed</span>;
}
