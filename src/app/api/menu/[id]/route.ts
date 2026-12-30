import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/schema";
import { pool } from "@/lib/db";
import { normalizeMenuItem } from "@/lib/format";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSchema();
    const { id } = await context.params;
    const itemId = Number(id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return NextResponse.json({ error: "Invalid item ID" }, { status: 400 });
    }

    const body = await request.json();
    const existingRes = await pool.query(
      `SELECT * FROM menu_items WHERE id = $1;`,
      [itemId]
    );
    if (existingRes.rows.length === 0) {
      return NextResponse.json({ error: "Menu item not found" }, { status: 404 });
    }
    const existing = existingRes.rows[0];

    const { rows } = await pool.query(
      `UPDATE menu_items
       SET name = $1,
           description = $2,
           category = $3,
           goal_tag = $4,
           price = $5,
           calories = $6,
           protein_g = $7,
           carbs_g = $8,
           fats_g = $9,
           prep_time_min = $10,
           is_veg = $11,
           is_available = $12,
           is_popular = $13,
           image_url = $14
       WHERE id = $15
       RETURNING *;`,
      [
        body.name !== undefined ? String(body.name).trim() : existing.name,
        body.description !== undefined
          ? String(body.description).trim()
          : existing.description,
        body.category !== undefined
          ? String(body.category).trim()
          : existing.category,
        body.goal_tag !== undefined
          ? String(body.goal_tag).trim()
          : existing.goal_tag,
        body.price !== undefined ? Math.round(Number(body.price)) : existing.price,
        body.calories !== undefined
          ? Math.round(Number(body.calories))
          : existing.calories,
        body.protein_g !== undefined
          ? Number(body.protein_g)
          : existing.protein_g,
        body.carbs_g !== undefined ? Number(body.carbs_g) : existing.carbs_g,
        body.fats_g !== undefined ? Number(body.fats_g) : existing.fats_g,
        body.prep_time_min !== undefined
          ? Math.round(Number(body.prep_time_min))
          : existing.prep_time_min,
        body.is_veg !== undefined ? Boolean(body.is_veg) : existing.is_veg,
        body.is_available !== undefined
          ? Boolean(body.is_available)
          : existing.is_available,
        body.is_popular !== undefined
          ? Boolean(body.is_popular)
          : existing.is_popular,
        body.image_url !== undefined
          ? String(body.image_url).trim()
          : existing.image_url,
        itemId,
      ]
    );

    return NextResponse.json({ item: normalizeMenuItem(rows[0]) });
  } catch (error) {
    console.error("PATCH /api/menu/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update menu item" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSchema();
    const { id } = await context.params;
    const itemId = Number(id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return NextResponse.json({ error: "Invalid item ID" }, { status: 400 });
    }

    const { rowCount } = await pool.query(
      `DELETE FROM menu_items WHERE id = $1;`,
      [itemId]
    );
    if (rowCount === 0) {
      return NextResponse.json({ error: "Menu item not found" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/menu/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete menu item" },
      { status: 500 }
    );
  }
}
