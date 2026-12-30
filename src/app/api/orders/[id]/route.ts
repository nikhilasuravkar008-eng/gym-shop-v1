import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/schema";
import { pool } from "@/lib/db";
import { normalizeOrder, normalizeOrderItem } from "@/lib/format";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSchema();
    const { id } = await context.params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
    }

    const orderRes = await pool.query(`SELECT * FROM orders WHERE id = $1;`, [
      orderId,
    ]);
    if (orderRes.rows.length === 0) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const itemsRes = await pool.query(
      `SELECT * FROM order_items WHERE order_id = $1 ORDER BY id ASC;`,
      [orderId]
    );

    return NextResponse.json({
      order: normalizeOrder(
        orderRes.rows[0],
        itemsRes.rows.map(normalizeOrderItem)
      ),
    });
  } catch (error) {
    console.error("GET /api/orders/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to load order" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSchema();
    const { id } = await context.params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
    }

    const body = await request.json();
    const action = String(body.action ?? "");

    let query = "";
    if (action === "confirm_payment") {
      query = `UPDATE orders
               SET payment_status = 'paid',
                   kitchen_status = CASE WHEN kitchen_status = 'awaiting_payment' THEN 'queued' ELSE kitchen_status END,
                   paid_at = COALESCE(paid_at, NOW())
               WHERE id = $1
               RETURNING *;`;
    } else if (action === "cancel_order") {
      query = `UPDATE orders
               SET payment_status = 'cancelled',
                   kitchen_status = 'cancelled'
               WHERE id = $1
               RETURNING *;`;
    } else if (action === "start_preparing") {
      query = `UPDATE orders
               SET kitchen_status = 'preparing'
               WHERE id = $1 AND payment_status = 'paid'
               RETURNING *;`;
    } else if (action === "mark_ready") {
      query = `UPDATE orders
               SET kitchen_status = 'ready',
                   ready_at = COALESCE(ready_at, NOW())
               WHERE id = $1 AND payment_status = 'paid'
               RETURNING *;`;
    } else if (action === "mark_completed") {
      query = `UPDATE orders
               SET kitchen_status = 'completed'
               WHERE id = $1 AND payment_status = 'paid'
               RETURNING *;`;
    } else {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }

    const orderRes = await pool.query(query, [orderId]);
    if (orderRes.rows.length === 0) {
      return NextResponse.json(
        { error: "Order not found or invalid state transition" },
        { status: 404 }
      );
    }

    const itemsRes = await pool.query(
      `SELECT * FROM order_items WHERE order_id = $1 ORDER BY id ASC;`,
      [orderId]
    );

    return NextResponse.json({
      order: normalizeOrder(
        orderRes.rows[0],
        itemsRes.rows.map(normalizeOrderItem)
      ),
    });
  } catch (error) {
    console.error("PATCH /api/orders/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update order" },
      { status: 500 }
    );
  }
}
