"use client";

import { useCallback, useEffect, useState } from "react";
import { AppNav } from "@/components/AppNav";
import { StaffPinGate } from "@/components/StaffPinGate";
import { GOAL_LABELS, type GoalTag, type MenuItem, type Order, type ShopSettings } from "@/lib/types";

interface ReportSummary {
  today_revenue: number;
  today_orders: number;
  today_upi: number;
  today_cash: number;
  total_revenue: number;
  total_orders: number;
  pending_payments: number;
  active_kitchen: number;
}

interface TopItem {
  item_name: string;
  total_qty: number;
  total_sales: number;
}

export default function AdminPage() {
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [topItems, setTopItems] = useState<TopItem[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<ShopSettings | null>(null);

  const [shopName, setShopName] = useState("");
  const [upiId, setUpiId] = useState("");
  const [upiPayee, setUpiPayee] = useState("");
  const [staticQrUrl, setStaticQrUrl] = useState("");
  const [settingsMsg, setSettingsMsg] = useState("");

  // New item form
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Bowls");
  const [goalTag, setGoalTag] = useState<GoalTag>("high_protein");
  const [price, setPrice] = useState("");
  const [calories, setCalories] = useState("");
  const [proteinG, setProteinG] = useState("");
  const [carbsG, setCarbsG] = useState("");
  const [fatsG, setFatsG] = useState("");
  const [prepTime, setPrepTime] = useState("10");
  const [isVeg, setIsVeg] = useState(false);
  const [isPopular, setIsPopular] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [menuMsg, setMenuMsg] = useState("");
  const [showMenu, setShowMenu] = useState(false);

  const loadAll = useCallback(async () => {
    const [repRes, menuRes, ordRes, setRes] = await Promise.all([
      fetch("/api/reports", { cache: "no-store" }),
      fetch("/api/menu", { cache: "no-store" }),
      fetch("/api/orders?scope=all", { cache: "no-store" }),
      fetch("/api/settings", { cache: "no-store" }),
    ]);

    if (repRes.ok) {
      const d = await repRes.json();
      setSummary(d.summary);
      setTopItems(d.topItems ?? []);
    }
    if (menuRes.ok) {
      const d = await menuRes.json();
      setMenu(d.items ?? []);
    }
    if (ordRes.ok) {
      const d = await ordRes.json();
      setOrders(d.orders ?? []);
    }
    if (setRes.ok) {
      const d = await setRes.json();
      if (d.settings) {
        setSettings(d.settings);
        setShopName(d.settings.shop_name);
        setUpiId(d.settings.upi_id);
        setUpiPayee(d.settings.upi_payee_name);
        setStaticQrUrl(d.settings.static_qr_url ?? "");
      }
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadAll());
  }, [loadAll]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsMsg("");
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shop_name: shopName,
        upi_id: upiId,
        upi_payee_name: upiPayee,
        static_qr_url: staticQrUrl,
      }),
    });
    if (res.ok) {
      setSettingsMsg("Shop & UPI settings saved!");
      await loadAll();
    } else {
      setSettingsMsg("Failed to save settings.");
    }
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 600;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setImageUrl(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleAddMenuItem(e: React.FormEvent) {
    e.preventDefault();
    setMenuMsg("");
    const res = await fetch("/api/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        description,
        category,
        goal_tag: goalTag,
        price: Number(price),
        calories: Number(calories),
        protein_g: Number(proteinG),
        carbs_g: Number(carbsG),
        fats_g: Number(fatsG),
        prep_time_min: Number(prepTime),
        is_veg: isVeg,
        is_popular: isPopular,
        image_url: imageUrl,
      }),
    });
    if (res.ok) {
      setName("");
      setDescription("");
      setPrice("");
      setCalories("");
      setProteinG("");
      setCarbsG("");
      setFatsG("");
      setIsPopular(false);
      setImageUrl("");
      setMenuMsg("Menu item added!");
      await loadAll();
    } else {
      setMenuMsg("Please enter a valid item name and price.");
    }
  }

  async function togglePopular(item: MenuItem) {
    await fetch(`/api/menu/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_popular: !item.is_popular }),
    });
    await loadAll();
  }

  async function toggleAvailability(item: MenuItem) {
    await fetch(`/api/menu/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_available: !item.is_available }),
    });
    await loadAll();
  }

  async function deleteItem(id: number) {
    await fetch(`/api/menu/${id}`, { method: "DELETE" });
    await loadAll();
  }

  return (
    <StaffPinGate>
      <AppNav shopName={settings?.shop_name} />
      <main className="container">
        <div className="page-header">
          <div>
            <h1 className="page-title">Business &amp; Menu Dashboard</h1>
            <p className="page-subtitle">
              Track daily sales, manage menu items &amp; macros, and configure your UPI ID.
            </p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={loadAll}>
            Refresh Data
          </button>
        </div>

        {summary && (
          <section className="stats-grid">
            <div className="card">
              <div className="stat-label">Today&apos;s Revenue</div>
              <div className="stat-value">₹{summary.today_revenue}</div>
              <div style={{ fontSize: "0.8rem", color: "var(--ink-subtle)" }}>
                UPI: ₹{summary.today_upi} • Cash: ₹{summary.today_cash}
              </div>
            </div>
            <div className="card">
              <div className="stat-label">Today&apos;s Paid Orders</div>
              <div className="stat-value">{summary.today_orders}</div>
              <div style={{ fontSize: "0.8rem", color: "var(--ink-subtle)" }}>
                Pending UPI: {summary.pending_payments} • In Kitchen: {summary.active_kitchen}
              </div>
            </div>
            <div className="card">
              <div className="stat-label">All-Time Revenue</div>
              <div className="stat-value">₹{summary.total_revenue}</div>
              <div style={{ fontSize: "0.8rem", color: "var(--ink-subtle)" }}>
                Total Paid Orders: {summary.total_orders}
              </div>
            </div>
          </section>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: 16,
            marginBottom: 24,
          }}
        >
          <section className="card">
            <h2 style={{ fontSize: "1.08rem", fontWeight: 800, marginBottom: 12 }}>
              Shop &amp; UPI Settings
            </h2>
            <form onSubmit={handleSaveSettings}>
              <div className="form-group">
                <label className="form-label" htmlFor="set-shop">Shop Name</label>
                <input
                  id="set-shop"
                  className="input"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="set-upi">Your UPI ID</label>
                <input
                  id="set-upi"
                  className="input"
                  placeholder="e.g. yourname@okicici"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="set-payee">Payee Display Name</label>
                <input
                  id="set-payee"
                  className="input"
                  value={upiPayee}
                  onChange={(e) => setUpiPayee(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="set-qr">
                  Static QR Image URL (Optional — leave blank to auto-generate exact-amount UPI QR)
                </label>
                <input
                  id="set-qr"
                  className="input"
                  placeholder="https://... or /my-qr.png"
                  value={staticQrUrl}
                  onChange={(e) => setStaticQrUrl(e.target.value)}
                />
              </div>
              {settingsMsg && (
                <div style={{ fontSize: "0.86rem", color: "var(--primary-hover)", marginBottom: 10 }}>
                  {settingsMsg}
                </div>
              )}
              <button type="submit" className="btn btn-primary">
                Save UPI Settings
              </button>
            </form>
          </section>

          <section className="card">
            <h2 style={{ fontSize: "1.08rem", fontWeight: 800, marginBottom: 12 }}>
              Top Selling Items
            </h2>
            {topItems.length === 0 ? (
              <div className="empty-state">No paid orders yet to rank items.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Qty Sold</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {topItems.map((it) => (
                    <tr key={it.item_name}>
                      <td>{it.item_name}</td>
                      <td>{it.total_qty}</td>
                      <td>₹{it.total_sales}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <section className="card" style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: "1.08rem", fontWeight: 800, marginBottom: 12 }}>
            Add New Menu Item
          </h2>
          <form onSubmit={handleAddMenuItem}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: 12,
              }}
            >
              <div className="form-group">
                <label className="form-label" htmlFor="m-name">Item Name *</label>
                <input
                  id="m-name"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="m-cat">Category</label>
                <select
                  id="m-cat"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="Bowls">Bowls</option>
                  <option value="Shakes">Shakes</option>
                  <option value="Wraps">Wraps</option>
                  <option value="Snacks">Snacks</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="m-goal">Fitness Goal</label>
                <select
                  id="m-goal"
                  className="select"
                  value={goalTag}
                  onChange={(e) => setGoalTag(e.target.value as GoalTag)}
                >
                  <option value="high_protein">High Protein</option>
                  <option value="fat_loss">Fat Loss</option>
                  <option value="muscle_gain">Muscle Gain</option>
                  <option value="balanced">Balanced</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="m-price">Price (₹) *</label>
                <input
                  id="m-price"
                  className="input"
                  type="number"
                  min="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="m-cal">Calories (kcal)</label>
                <input
                  id="m-cal"
                  className="input"
                  type="number"
                  min="0"
                  value={calories}
                  onChange={(e) => setCalories(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="m-pro">Protein (g)</label>
                <input
                  id="m-pro"
                  className="input"
                  type="number"
                  step="0.5"
                  min="0"
                  value={proteinG}
                  onChange={(e) => setProteinG(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="m-carb">Carbs (g)</label>
                <input
                  id="m-carb"
                  className="input"
                  type="number"
                  step="0.5"
                  min="0"
                  value={carbsG}
                  onChange={(e) => setCarbsG(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="m-fat">Fats (g)</label>
                <input
                  id="m-fat"
                  className="input"
                  type="number"
                  step="0.5"
                  min="0"
                  value={fatsG}
                  onChange={(e) => setFatsG(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="m-prep">Prep Time (min)</label>
                <input
                  id="m-prep"
                  className="input"
                  type="number"
                  min="1"
                  value={prepTime}
                  onChange={(e) => setPrepTime(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="m-desc">Ingredients / Description</label>
              <input
                id="m-desc"
                className="input"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. 200g chicken breast, quinoa, broccoli..."
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="m-photo">
                Food Photo (Upload from phone/PC or paste URL)
              </label>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <input
                  id="m-photo"
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                />
                <input
                  className="input"
                  style={{ flex: 1, minWidth: 200 }}
                  placeholder="Or paste image URL (optional)"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={isVeg}
                  onChange={(e) => setIsVeg(e.target.checked)}
                />
                Vegetarian Item
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={isPopular}
                  onChange={(e) => setIsPopular(e.target.checked)}
                />
                ★ Most Popular
              </label>

              <button type="submit" className="btn btn-primary">
                + Add to Menu
              </button>

              {menuMsg && (
                <span style={{ fontSize: "0.86rem", color: "var(--primary-hover)" }}>
                  {menuMsg}
                </span>
              )}
            </div>
          </form>
        </section>

        <section className="card" style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: "1.08rem", fontWeight: 800, marginBottom: 12 }}>
            Recent Orders ({orders.length})
          </h2>
          <div className="table-wrap">
            {orders.length === 0 ? (
              <div className="empty-state">No orders recorded yet.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Kitchen</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.slice(0, 25).map((o) => (
                    <tr key={o.id}>
                      <td>#{o.token_number}</td>
                      <td>
                        {o.customer_name}
                        {o.customer_phone ? ` (${o.customer_phone})` : ""}
                      </td>
                      <td>
                        {o.items.map((i) => `${i.item_name} ×${i.quantity}`).join(", ")}
                      </td>
                      <td>₹{o.total_price}</td>
                      <td>
                        {o.payment_method.toUpperCase()} ({o.payment_status})
                      </td>
                      <td>{o.kitchen_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <section className="card">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <h2 style={{ fontSize: "1.08rem", fontWeight: 800 }}>
              Current Menu ({menu.length} items)
            </h2>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowMenu((v) => !v)}
            >
              {showMenu ? "Hide Menu" : "Show Menu"}
            </button>
          </div>

          {showMenu && (
            <div className="table-wrap" style={{ marginTop: 14 }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Goal</th>
                    <th>Macros</th>
                    <th>Price</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {menu.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name}</strong>
                        <div style={{ fontSize: "0.78rem", color: "var(--ink-subtle)" }}>
                          {item.category} • {item.is_veg ? "Veg" : "Non-Veg"}
                        </div>
                      </td>
                      <td>{GOAL_LABELS[item.goal_tag]?.label ?? item.goal_tag}</td>
                      <td>
                        {item.protein_g}g P • {item.calories} kcal
                      </td>
                      <td>₹{item.price}</td>
                      <td>
                        <span
                          className={`badge ${
                            item.is_available ? "badge-paid" : "badge-cancelled"
                          }`}
                        >
                          {item.is_available ? "In Stock" : "Out of Stock"}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => togglePopular(item)}
                          >
                            {item.is_popular ? "★ Popular" : "☆ Popular"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => toggleAvailability(item)}
                          >
                            {item.is_available ? "Mark Out" : "Mark In"}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => {
                              if (window.confirm(`Delete "${item.name}"?`)) {
                                void deleteItem(item.id);
                              }
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </StaffPinGate>
  );
}
