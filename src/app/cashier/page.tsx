"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { StaffPinGate } from "@/components/StaffPinGate";
import { formatOrderType, type MenuItem, type Order, type OrderType, type PaymentMethod } from "@/lib/types";
import { playDing } from "@/lib/sound";

export default function CashierPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const prevPendingIds = useRef<Set<number> | null>(null);

  const [counterModalOpen, setCounterModalOpen] = useState(false);
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [orderType, setOrderType] = useState<OrderType>("dine_in");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [notes, setNotes] = useState("");
  const [cartQty, setCartQty] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/orders?scope=cashier", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const nextOrders: Order[] = data.orders ?? [];
        const pendingIds = new Set(
          nextOrders.filter((o) => o.payment_status === "pending").map((o) => o.id)
        );
        if (prevPendingIds.current !== null && soundOn) {
          for (const id of pendingIds) {
            if (!prevPendingIds.current.has(id)) {
              playDing("staff");
              break;
            }
          }
        }
        prevPendingIds.current = pendingIds;
        setOrders(nextOrders);
      }
    } finally {
      setLoading(false);
    }
  }, [soundOn]);

  useEffect(() => {
    fetchOrders();
    fetch("/api/menu?available=true", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items) setMenuItems(d.items);
      })
      .catch(() => {});

    const timer = setInterval(fetchOrders, 3000);
    return () => clearInterval(timer);
  }, [fetchOrders]);

  async function handleAction(orderId: number, action: "confirm_payment" | "cancel_order") {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        await fetchOrders();
      }
    } finally {
      setBusyId(null);
    }
  }

  function adjustQty(itemId: number, delta: number) {
    setCartQty((prev) => {
      const next = (prev[itemId] ?? 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  }

  const counterTotal = menuItems.reduce(
    (sum, item) => sum + (cartQty[item.id] ?? 0) * item.price,
    0
  );

  async function handleCreateCounterOrder(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const selected = Object.entries(cartQty)
      .filter(([, qty]) => qty > 0)
      .map(([id, quantity]) => ({ menu_item_id: Number(id), quantity }));

    if (!custName.trim()) {
      setFormError("Customer name is required.");
      return;
    }
    if (selected.length === 0) {
      setFormError("Select at least one item.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: custName.trim(),
          customer_phone: custPhone.trim(),
          order_type: orderType,
          payment_method: paymentMethod,
          notes: notes.trim(),
          mark_paid: true,
          items: selected,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error ?? "Failed to create order.");
        return;
      }
      setCustName("");
      setCustPhone("");
      setNotes("");
      setCartQty({});
      setCounterModalOpen(false);
      await fetchOrders();
    } catch {
      setFormError("Network error.");
    } finally {
      setSubmitting(false);
    }
  }

  const pendingOrders = orders.filter((o) => o.payment_status === "pending");
  const recentConfirmed = orders.filter((o) => o.payment_status !== "pending");

  return (
    <StaffPinGate>
      <AppNav />
      <main className="container">
        <div className="page-header">
          <div>
            <h1 className="page-title">Cashier Counter</h1>
            <p className="page-subtitle">
              Confirm incoming UPI or Cash orders to send them to the kitchen.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setSoundOn((s) => !s)}
            >
              {soundOn ? "🔔 Sound On" : "🔕 Muted"}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setCounterModalOpen(true)}
            >
              + New Cash / Counter Order
            </button>
          </div>
        </div>

        <section style={{ marginBottom: 28 }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 800, marginBottom: 12 }}>
            Pending UPI Confirmations ({pendingOrders.length})
          </h2>

          {loading ? (
            <div className="card empty-state">Loading orders...</div>
          ) : pendingOrders.length === 0 ? (
            <div className="card empty-state">
              No pending UPI payments right now. New customer orders appear automatically.
            </div>
          ) : (
            <div className="orders-grid">
              {pendingOrders.map((order) => (
                <article key={order.id} className="card" style={{ borderColor: "#fde68a" }}>
                  <div className="menu-card-top">
                    <span className="token-tag">#{order.token_number}</span>
                    <span className="badge badge-pending">
                      {order.payment_method === "cash" ? "Awaiting Cash" : "Awaiting UPI"}
                    </span>
                  </div>

                  <div style={{ marginTop: 10 }}>
                    <div style={{ fontWeight: 700, fontSize: "1.02rem" }}>
                      {order.customer_name}
                      {order.customer_phone ? ` (${order.customer_phone})` : ""}
                    </div>
                    <div style={{ fontSize: "0.84rem", color: "var(--ink-subtle)" }}>
                      {formatOrderType(order.order_type)} •{" "}
                      {new Date(order.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>

                  <ul style={{ listStyle: "none", margin: "12px 0", fontSize: "0.9rem" }}>
                    {order.items.map((it) => (
                      <li
                        key={it.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          padding: "4px 0",
                          borderBottom: "1px dashed var(--border)",
                        }}
                      >
                        <span>
                          {it.item_name} × {it.quantity}
                        </span>
                        <strong>₹{it.unit_price * it.quantity}</strong>
                      </li>
                    ))}
                  </ul>

                  {order.notes && (
                    <div style={{ fontSize: "0.84rem", color: "var(--warning)", marginBottom: 10 }}>
                      Note: {order.notes}
                    </div>
                  )}

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontWeight: 800,
                      fontSize: "1.1rem",
                      marginBottom: 12,
                    }}
                  >
                    <span>Total to Verify</span>
                    <span>₹{order.total_price}</span>
                  </div>

                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ flex: 1 }}
                      disabled={busyId === order.id}
                      onClick={() => handleAction(order.id, "confirm_payment")}
                    >
                      ✓ Confirm Paid
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyId === order.id}
                      onClick={() => handleAction(order.id, "cancel_order")}
                    >
                      Cancel
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 800, marginBottom: 12 }}>
            Today&apos;s Processed Orders ({recentConfirmed.length})
          </h2>
          <div className="card table-wrap">
            {recentConfirmed.length === 0 ? (
              <div className="empty-state">No processed orders yet today.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Customer</th>
                    <th>Type</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Kitchen Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentConfirmed.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <strong>#{o.token_number}</strong>
                      </td>
                      <td>{o.customer_name}</td>
                      <td>{formatOrderType(o.order_type)}</td>
                      <td style={{ textTransform: "uppercase" }}>{o.payment_method}</td>
                      <td>₹{o.total_price}</td>
                      <td>
                        <span
                          className={`badge ${
                            o.payment_status === "cancelled"
                              ? "badge-cancelled"
                              : o.kitchen_status === "ready" || o.kitchen_status === "completed"
                              ? "badge-ready"
                              : "badge-preparing"
                          }`}
                        >
                          {o.payment_status === "cancelled" ? "Cancelled" : o.kitchen_status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>

      {counterModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card">
            <div className="modal-header">
              <h2 style={{ fontSize: "1.2rem", fontWeight: 800 }}>New Counter Order</h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setCounterModalOpen(false)}
              >
                Close
              </button>
            </div>

            {formError && <div className="alert-error">{formError}</div>}

            <form onSubmit={handleCreateCounterOrder}>
              <div className="form-group">
                <label className="form-label" htmlFor="cashier-cust-name">
                  Customer Name *
                </label>
                <input
                  id="cashier-cust-name"
                  className="input"
                  type="text"
                  placeholder="e.g. Walk-in / Amit"
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="cashier-cust-phone">
                  Phone (Optional)
                </label>
                <input
                  id="cashier-cust-phone"
                  className="input"
                  type="tel"
                  value={custPhone}
                  onChange={(e) => setCustPhone(e.target.value)}
                />
              </div>

              <div className="form-group">
                <span className="form-label">Order Type</span>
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
                <span className="form-label">Payment Method (Paid Now)</span>
                <div className="segmented">
                  <button
                    type="button"
                    className={`seg-btn ${paymentMethod === "cash" ? "active" : ""}`}
                    onClick={() => setPaymentMethod("cash")}
                  >
                    Cash
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${paymentMethod === "upi" ? "active" : ""}`}
                    onClick={() => setPaymentMethod("upi")}
                  >
                    UPI (Counter)
                  </button>
                </div>
              </div>

              <div className="form-group">
                <span className="form-label">Select Items</span>
                <div
                  style={{
                    maxHeight: 210,
                    overflowY: "auto",
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                    padding: 8,
                  }}
                >
                  {menuItems.map((item) => {
                    const q = cartQty[item.id] ?? 0;
                    return (
                      <div
                        key={item.id}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "6px 4px",
                          borderBottom: "1px solid var(--border)",
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>{item.name}</div>
                          <div style={{ fontSize: "0.78rem", color: "var(--ink-subtle)" }}>
                            ₹{item.price} • {item.protein_g}g P
                          </div>
                        </div>
                        <div className="qty-control">
                          <button
                            type="button"
                            className="qty-btn"
                            onClick={() => adjustQty(item.id, -1)}
                          >
                            −
                          </button>
                          <span className="qty-num">{q}</span>
                          <button
                            type="button"
                            className="qty-btn"
                            onClick={() => adjustQty(item.id, 1)}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="cashier-notes">
                  Notes (Optional)
                </label>
                <input
                  id="cashier-notes"
                  className="input"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: "100%" }}
                disabled={submitting || counterTotal === 0}
              >
                {submitting
                  ? "Sending to Kitchen..."
                  : `Confirm Paid (₹${counterTotal}) & Send to Kitchen`}
              </button>
            </form>
          </div>
        </div>
      )}
    </StaffPinGate>
  );
}
