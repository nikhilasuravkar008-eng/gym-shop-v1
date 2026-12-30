import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/schema";
import { pool } from "@/lib/db";
import { normalizeOrder, normalizeOrderItem } from "@/lib/format";
import type { OrderItem } from "@/lib/types";

export async function GET(request: Request) {
  try {
    await ensureSchema();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") ?? "all";

    let whereClause = "";
    if (scope === "cashier") {
      whereClause = `WHERE payment_status = 'pending' OR (created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date`;
    } else if (scope === "kitchen") {
      whereClause = `WHERE payment_status = 'paid' AND kitchen_status IN ('queued', 'preparing', 'ready')`;
    }

    const orderBy =
      scope === "kitchen"
        ? `ORDER BY CASE kitchen_status WHEN 'preparing' THEN 1 WHEN 'queued' THEN 2 WHEN 'ready' THEN 3 ELSE 4 END, id ASC`
        : `ORDER BY id DESC LIMIT 100`;

    const ordersRes = await pool.query(
      `SELECT * FROM orders ${whereClause} ${orderBy};`
    );

    if (ordersRes.rows.length === 0) {
      return NextResponse.json({ orders: [] });
    }

    const orderIds = ordersRes.rows.map((r) => Number(r.id));
    const itemsRes = await pool.query(
      `SELECT * FROM order_items WHERE order_id = ANY($1::int[]) ORDER BY id ASC;`,
      [orderIds]
    );

    const itemsByOrder = new Map<number, OrderItem[]>();
    for (const row of itemsRes.rows) {
      const normalized = normalizeOrderItem(row);
      const list = itemsByOrder.get(normalized.order_id) ?? [];
      list.push(normalized);
      itemsByOrder.set(normalized.order_id, list);
    }

    const orders = ordersRes.rows.map((row) =>
      normalizeOrder(row, itemsByOrder.get(Number(row.id)) ?? [])
    );

    return NextResponse.json({ orders });
  } catch (error) {
    console.error("GET /api/orders error:", error);
    return NextResponse.json(
      { error: "Failed to load orders" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  await ensureSchema();
  const client = await pool.connect();

  try {
    const body = await request.json();
    const customerName = String(body.customer_name ?? "").trim();
    const customerPhone = String(body.customer_phone ?? "").trim();
    const orderType = body.order_type === "takeaway" ? "takeaway" : "dine_in";
    const paymentMethod = body.payment_method === "cash" ? "cash" : "upi";
    const notes = String(body.notes ?? "").trim();
    const markPaid = Boolean(body.mark_paid);
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (!customerName) {
      return NextResponse.json(
        { error: "Customer name is required" },
        { status: 400 }
      );
    }
    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "At least one item is required" },
        { status: 400 }
      );
    }

    await client.query("BEGIN");

    const itemIds = rawItems
      .map((i: { menu_item_id?: unknown }) => Number(i.menu_item_id))
      .filter((id: number) => Number.isInteger(id) && id > 0);

    if (itemIds.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Invalid menu items" },
        { status: 400 }
      );
    }

    const menuRes = await client.query(
      `SELECT * FROM menu_items WHERE id = ANY($1::int[]);`,
      [itemIds]
    );
    const menuMap = new Map<number, Record<string, unknown>>();
    for (const row of menuRes.rows) {
      menuMap.set(Number(row.id), row);
    }

    let totalPrice = 0;
    let totalCalories = 0;
    let totalProtein = 0;
    let totalCarbs = 0;
    let totalFats = 0;

    const preparedItems: Array<{
      menu_item_id: number;
      item_name: string;
      quantity: number;
      unit_price: number;
      unit_calories: number;
      unit_protein_g: number;
      unit_carbs_g: number;
      unit_fats_g: number;
    }> = [];

    for (const raw of rawItems as Array<{
      menu_item_id?: unknown;
      quantity?: unknown;
    }>) {
      const id = Number(raw.menu_item_id);
      const qty = Math.max(1, Math.min(50, Math.round(Number(raw.quantity ?? 1))));
      const menu = menuMap.get(id);
      if (!menu) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: `Menu item #${id} not found` },
          { status: 400 }
        );
      }

      const unitPrice = Number(menu.price);
      const unitCalories = Number(menu.calories);
      const unitProtein = Number(menu.protein_g);
      const unitCarbs = Number(menu.carbs_g);
      const unitFats = Number(menu.fats_g);

      totalPrice += unitPrice * qty;
      totalCalories += unitCalories * qty;
      totalProtein += unitProtein * qty;
      totalCarbs += unitCarbs * qty;
      totalFats += unitFats * qty;

      preparedItems.push({
        menu_item_id: id,
        item_name: String(menu.name),
        quantity: qty,
        unit_price: unitPrice,
        unit_calories: unitCalories,
        unit_protein_g: unitProtein,
        unit_carbs_g: unitCarbs,
        unit_fats_g: unitFats,
      });
    }

    const tokenRes = await client.query<{ next_token: number }>(
      `SELECT COALESCE(MAX(token_number), 100) + 1 AS next_token
       FROM orders
       WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date;`
    );
    const tokenNumber = Number(tokenRes.rows[0]?.next_token ?? 101);

    const paymentStatus = markPaid ? "paid" : "pending";
    const kitchenStatus = markPaid ? "queued" : "awaiting_payment";

    const orderRes = await client.query(
      `INSERT INTO orders
        (token_number, customer_name, customer_phone, order_type, payment_method, payment_status, kitchen_status,
         total_price, total_calories, total_protein_g, total_carbs_g, total_fats_g, notes, paid_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *;`,
      [
        tokenNumber,
        customerName,
        customerPhone,
        orderType,
        paymentMethod,
        paymentStatus,
        kitchenStatus,
        totalPrice,
        totalCalories,
        Number(totalProtein.toFixed(1)),
        Number(totalCarbs.toFixed(1)),
        Number(totalFats.toFixed(1)),
        notes,
        markPaid ? new Date().toISOString() : null,
      ]
    );

    const createdOrder = orderRes.rows[0];
    const insertedItems: OrderItem[] = [];

    for (const item of preparedItems) {
      const oiRes = await client.query(
        `INSERT INTO order_items
          (order_id, menu_item_id, item_name, quantity, unit_price, unit_calories, unit_protein_g, unit_carbs_g, unit_fats_g)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING *;`,
        [
          createdOrder.id,
          item.menu_item_id,
          item.item_name,
          item.quantity,
          item.unit_price,
          item.unit_calories,
          item.unit_protein_g,
          item.unit_carbs_g,
          item.unit_fats_g,
        ]
      );
      insertedItems.push(normalizeOrderItem(oiRes.rows[0]));
    }

    await client.query("COMMIT");

    return NextResponse.json(
      { order: normalizeOrder(createdOrder, insertedItems) },
      { status: 201 }
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("POST /api/orders error:", error);
    return NextResponse.json(
      { error: "Failed to place order" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
