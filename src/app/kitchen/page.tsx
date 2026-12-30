"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { StaffPinGate } from "@/components/StaffPinGate";
import { formatOrderType, type Order } from "@/lib/types";
import { playDing } from "@/lib/sound";

export default function KitchenPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const prevQueuedIds = useRef<Set<number> | null>(null);

  const fetchKitchen = useCallback(async () => {
    try {
      const res = await fetch("/api/orders?scope=kitchen", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const nextOrders: Order[] = data.orders ?? [];
        const queuedIds = new Set(
          nextOrders.filter((o) => o.kitchen_status === "queued").map((o) => o.id)
        );
        if (prevQueuedIds.current !== null && soundOn) {
          for (const id of queuedIds) {
            if (!prevQueuedIds.current.has(id)) {
              playDing("staff");
              break;
            }
          }
        }
        prevQueuedIds.current = queuedIds;
        setOrders(nextOrders);
      }
    } finally {
      setLoading(false);
    }
  }, [soundOn]);

  useEffect(() => {
    fetchKitchen();
    const timer = setInterval(fetchKitchen, 3000);
    return () => clearInterval(timer);
  }, [fetchKitchen]);

  async function updateKitchenStatus(
    orderId: number,
    action: "start_preparing" | "mark_ready" | "mark_completed"
  ) {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        await fetchKitchen();
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <StaffPinGate>
      <AppNav />
      <main className="container">
        <div className="page-header">
          <div>
            <h1 className="page-title">Kitchen Display (KDS)</h1>
            <p className="page-subtitle">
              Only paid &amp; confirmed orders appear here. Tap to update preparation status.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setSoundOn((s) => !s)}
            >
              {soundOn ? "🔔 Sound On" : "🔕 Muted"}
            </button>
            <span className="badge badge-preparing" style={{ fontSize: "0.9rem", padding: "6px 14px" }}>
              Active Orders: {orders.length}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="card empty-state">Loading kitchen queue...</div>
        ) : orders.length === 0 ? (
          <div className="card empty-state">
            All caught up! Waiting for confirmed orders from the cashier.
          </div>
        ) : (
          <div className="orders-grid">
            {orders.map((order) => (
              <article
                key={order.id}
                className="card"
                style={{
                  borderColor:
                    order.kitchen_status === "ready"
                      ? "#10b981"
                      : order.kitchen_status === "preparing"
                      ? "#0ea5e9"
                      : "var(--border)",
                  borderWidth: 2,
                }}
              >
                <div className="menu-card-top">
                  <span className="token-tag">#{order.token_number}</span>
                  <span
                    className={`badge ${
                      order.kitchen_status === "ready"
                        ? "badge-ready"
                        : order.kitchen_status === "preparing"
                        ? "badge-preparing"
                        : "badge-queued"
                    }`}
                  >
                    {order.kitchen_status === "queued" && "New Order"}
                    {order.kitchen_status === "preparing" && "Preparing"}
                    {order.kitchen_status === "ready" && "Ready for Pickup"}
                  </span>
                </div>

                <div style={{ marginTop: 10 }}>
                  <div style={{ fontWeight: 700, fontSize: "1.05rem" }}>
                    {order.customer_name} •{" "}
                    <span style={{ color: "var(--primary-hover)" }}>
                      {formatOrderType(order.order_type).toUpperCase()}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--ink-subtle)" }}>
                    Paid at{" "}
                    {order.paid_at
                      ? new Date(order.paid_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "Counter"}
                  </div>
                </div>

                <ul style={{ listStyle: "none", margin: "14px 0" }}>
                  {order.items.map((it) => (
                    <li
                      key={it.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        padding: "7px 0",
                        borderBottom: "1px dashed var(--border)",
                        fontSize: "1rem",
                        fontWeight: 700,
                      }}
                    >
                      <span>{it.item_name}</span>
                      <span
                        style={{
                          background: "var(--surface-muted)",
                          padding: "2px 8px",
                          borderRadius: 6,
                        }}
                      >
                        × {it.quantity}
                      </span>
                    </li>
                  ))}
                </ul>

                {order.notes && (
                  <div
                    style={{
                      background: "var(--warning-soft)",
                      color: "var(--warning)",
                      padding: "8px 10px",
                      borderRadius: 8,
                      fontSize: "0.88rem",
                      fontWeight: 600,
                      marginBottom: 12,
                    }}
                  >
                    Note: {order.notes}
                  </div>
                )}

                <div>
                  {order.kitchen_status === "queued" && (
                    <button
                      type="button"
                      className="btn btn-dark"
                      style={{ width: "100%" }}
                      disabled={busyId === order.id}
                      onClick={() => updateKitchenStatus(order.id, "start_preparing")}
                    >
                      Start Preparing
                    </button>
                  )}
                  {order.kitchen_status === "preparing" && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ width: "100%" }}
                      disabled={busyId === order.id}
                      onClick={() => updateKitchenStatus(order.id, "mark_ready")}
                    >
                      ✓ Mark Ready
                    </button>
                  )}
                  {order.kitchen_status === "ready" && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ width: "100%" }}
                      disabled={busyId === order.id}
                      onClick={() => updateKitchenStatus(order.id, "mark_completed")}
                    >
                      Handed Over / Complete
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </StaffPinGate>
  );
}
