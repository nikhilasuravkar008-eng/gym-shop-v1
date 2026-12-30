import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/schema";
import { pool } from "@/lib/db";

export async function GET() {
  try {
    await ensureSchema();
    const { rows } = await pool.query(`SELECT * FROM shop_settings WHERE id = 1;`);
    return NextResponse.json({ settings: rows[0] });
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json(
      { error: "Failed to load shop settings" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    await ensureSchema();
    const body = await request.json();
    const shopName = String(body.shop_name ?? "").trim();
    const upiId = String(body.upi_id ?? "").trim();
    const upiPayeeName = String(body.upi_payee_name ?? shopName).trim();
    const staticQrUrl = String(body.static_qr_url ?? "").trim();

    if (!shopName || !upiId) {
      return NextResponse.json(
        { error: "Shop name and UPI ID are required" },
        { status: 400 }
      );
    }

    const { rows } = await pool.query(
      `UPDATE shop_settings
       SET shop_name = $1,
           upi_id = $2,
           upi_payee_name = $3,
           static_qr_url = $4,
           updated_at = NOW()
       WHERE id = 1
       RETURNING *;`,
      [shopName, upiId, upiPayeeName || shopName, staticQrUrl]
    );

    return NextResponse.json({ settings: rows[0] });
  } catch (error) {
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json(
      { error: "Failed to update shop settings" },
      { status: 500 }
    );
  }
}
