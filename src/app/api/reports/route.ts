import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/schema";
import { pool } from "@/lib/db";

export async function GET() {
  try {
    await ensureSchema();

    const summaryRes = await pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN payment_status = 'paid' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date THEN total_price ELSE 0 END), 0)::int AS today_revenue,
        COUNT(CASE WHEN payment_status = 'paid' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date THEN 1 END)::int AS today_orders,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' AND payment_method = 'upi' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date THEN total_price ELSE 0 END), 0)::int AS today_upi,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' AND payment_method = 'cash' AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date THEN total_price ELSE 0 END), 0)::int AS today_cash,
        COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_price ELSE 0 END), 0)::int AS total_revenue,
        COUNT(CASE WHEN payment_status = 'paid' THEN 1 END)::int AS total_orders,
        COUNT(CASE WHEN payment_status = 'pending' THEN 1 END)::int AS pending_payments,
        COUNT(CASE WHEN payment_status = 'paid' AND kitchen_status IN ('queued', 'preparing') THEN 1 END)::int AS active_kitchen
      FROM orders;
    `);

    const topItemsRes = await pool.query(`
      SELECT
        oi.item_name,
        SUM(oi.quantity)::int AS total_qty,
        SUM(oi.quantity * oi.unit_price)::int AS total_sales
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE o.payment_status = 'paid'
      GROUP BY oi.item_name
      ORDER BY total_qty DESC
      LIMIT 6;
    `);

    return NextResponse.json({
      summary: summaryRes.rows[0],
      topItems: topItemsRes.rows,
    });
  } catch (error) {
    console.error("GET /api/reports error:", error);
    return NextResponse.json(
      { error: "Failed to load reports" },
      { status: 500 }
    );
  }
}
