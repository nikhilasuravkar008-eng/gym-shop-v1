import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { ensureSchema } from "@/lib/schema";
import { pool } from "@/lib/db";
import { buildUpiUri } from "@/lib/format";

export async function GET(request: Request) {
  try {
    await ensureSchema();
    const { searchParams } = new URL(request.url);
    const amount = Math.max(1, Number(searchParams.get("amount") ?? 1));
    const note = String(searchParams.get("note") ?? "Gym Food Order").trim();

    const { rows } = await pool.query(`SELECT * FROM shop_settings WHERE id = 1;`);
    const settings = rows[0] ?? {
      shop_name: "IronBite Kitchen",
      upi_id: "ironbite@okaxis",
      upi_payee_name: "IronBite Kitchen",
      static_qr_url: "",
    };

    const upiUri = buildUpiUri({
      upiId: settings.upi_id,
      payeeName: settings.upi_payee_name || settings.shop_name,
      amount,
      note,
    });

    const qrDataUrl = await QRCode.toDataURL(upiUri, {
      width: 280,
      margin: 2,
      color: {
        dark: "#111827",
        light: "#ffffff",
      },
    });

    return NextResponse.json({
      qrDataUrl,
      upiUri,
      staticQrUrl: settings.static_qr_url || "",
      shopName: settings.shop_name,
      upiId: settings.upi_id,
    });
  } catch (error) {
    console.error("GET /api/upi-qr error:", error);
    return NextResponse.json(
      { error: "Failed to generate UPI QR" },
      { status: 500 }
    );
  }
}
