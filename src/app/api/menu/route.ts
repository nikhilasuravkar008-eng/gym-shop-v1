import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/schema";
import { pool } from "@/lib/db";
import { normalizeMenuItem } from "@/lib/format";

export async function GET(request: Request) {
  try {
    await ensureSchema();
    const { searchParams } = new URL(request.url);
    const availableOnly = searchParams.get("available") === "true";

    const query = availableOnly
      ? `SELECT * FROM menu_items WHERE is_available = true ORDER BY id ASC;`
      : `SELECT * FROM menu_items ORDER BY id ASC;`;

    const { rows } = await pool.query(query);
    return NextResponse.json({ items: rows.map(normalizeMenuItem) });
  } catch (error) {
    console.error("GET /api/menu error:", error);
    return NextResponse.json(
      { error: "Failed to load menu items" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await ensureSchema();
    const body = await request.json();

    const name = String(body.name ?? "").trim();
    const description = String(body.description ?? "").trim();
    const category = String(body.category ?? "Bowls").trim();
    const goalTag = String(body.goal_tag ?? "high_protein").trim();
    const price = Number(body.price);
    const calories = Number(body.calories ?? 0);
    const proteinG = Number(body.protein_g ?? 0);
    const carbsG = Number(body.carbs_g ?? 0);
    const fatsG = Number(body.fats_g ?? 0);
    const prepTimeMin = Number(body.prep_time_min ?? 10);
    const isVeg = Boolean(body.is_veg);
    const isAvailable = body.is_available !== false;
    const isPopular = Boolean(body.is_popular);
    const imageUrl = String(body.image_url ?? "").trim();

    if (!name || !Number.isFinite(price) || price <= 0) {
      return NextResponse.json(
        { error: "Valid item name and positive price are required" },
        { status: 400 }
      );
    }

    const { rows } = await pool.query(
      `INSERT INTO menu_items
        (name, description, category, goal_tag, price, calories, protein_g, carbs_g, fats_g, prep_time_min, is_veg, is_available, is_popular, image_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *;`,
      [
        name,
        description,
        category,
        goalTag,
        Math.round(price),
        Math.round(calories),
        proteinG,
        carbsG,
        fatsG,
        Math.round(prepTimeMin),
        isVeg,
        isAvailable,
        isPopular,
        imageUrl,
      ]
    );

    return NextResponse.json(
      { item: normalizeMenuItem(rows[0]) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/menu error:", error);
    return NextResponse.json(
      { error: "Failed to create menu item" },
      { status: 500 }
    );
  }
}
