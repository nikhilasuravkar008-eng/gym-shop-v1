import { pool } from "./db";

let initialized = false;
let initPromise: Promise<void> | null = null;

const SEED_MENU_ITEMS = [
  {
    name: "Grilled Chicken & Quinoa Power Bowl",
    description: "200g herb-grilled chicken breast, quinoa, steamed broccoli, roasted bell peppers, and light lemon dressing.",
    category: "Bowls",
    goal_tag: "high_protein",
    price: 260,
    calories: 480,
    protein_g: 46,
    carbs_g: 42,
    fats_g: 12,
    prep_time_min: 12,
    is_veg: false,
  },
  {
    name: "Lean Paneer Tikka Salad",
    description: "180g low-fat malai paneer, mixed greens, cucumber, cherry tomatoes, and mint-yogurt dressing.",
    category: "Bowls",
    goal_tag: "fat_loss",
    price: 220,
    calories: 340,
    protein_g: 28,
    carbs_g: 16,
    fats_g: 16,
    prep_time_min: 10,
    is_veg: true,
  },
  {
    name: "Double Whey Peanut Butter Shake",
    description: "2 scoops chocolate whey isolate, 1 tbsp natural peanut butter, banana, and chilled skim milk.",
    category: "Shakes",
    goal_tag: "muscle_gain",
    price: 190,
    calories: 520,
    protein_g: 50,
    carbs_g: 44,
    fats_g: 14,
    prep_time_min: 4,
    is_veg: true,
  },
  {
    name: "Egg White & Avocado Whole-Wheat Wrap",
    description: "6 boiled egg whites, mashed avocado, spinach, and spicy salsa in a high-fiber whole-wheat tortilla.",
    category: "Wraps",
    goal_tag: "fat_loss",
    price: 160,
    calories: 310,
    protein_g: 26,
    carbs_g: 28,
    fats_g: 9,
    prep_time_min: 8,
    is_veg: false,
  },
  {
    name: "Mass Gainer Chicken Rice & Beans",
    description: "220g peri-peri chicken, 200g brown rice, black beans, sweet corn, and garlic yogurt sauce.",
    category: "Bowls",
    goal_tag: "muscle_gain",
    price: 290,
    calories: 690,
    protein_g: 52,
    carbs_g: 78,
    fats_g: 16,
    prep_time_min: 12,
    is_veg: false,
  },
  {
    name: "Soya & Sprouts High-Protein Chaat",
    description: "Steamed soya chunks, moong sprouts, pomegranate, onion, and tangy chaat masala.",
    category: "Snacks",
    goal_tag: "balanced",
    price: 130,
    calories: 280,
    protein_g: 24,
    carbs_g: 32,
    fats_g: 5,
    prep_time_min: 6,
    is_veg: true,
  },
];

export async function ensureSchema(): Promise<void> {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const client = await pool.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS shop_settings (
          id INTEGER PRIMARY KEY DEFAULT 1,
          shop_name TEXT NOT NULL DEFAULT 'IronBite Kitchen',
          upi_id TEXT NOT NULL DEFAULT 'ironbite@okaxis',
          upi_payee_name TEXT NOT NULL DEFAULT 'IronBite Kitchen',
          static_qr_url TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS menu_items (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'Bowls',
          goal_tag TEXT NOT NULL DEFAULT 'high_protein',
          price INTEGER NOT NULL,
          calories INTEGER NOT NULL DEFAULT 0,
          protein_g NUMERIC(6,1) NOT NULL DEFAULT 0,
          carbs_g NUMERIC(6,1) NOT NULL DEFAULT 0,
          fats_g NUMERIC(6,1) NOT NULL DEFAULT 0,
          prep_time_min INTEGER NOT NULL DEFAULT 10,
          is_veg BOOLEAN NOT NULL DEFAULT false,
          is_available BOOLEAN NOT NULL DEFAULT true,
          is_popular BOOLEAN NOT NULL DEFAULT false,
          image_url TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS is_popular BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT '';

        CREATE TABLE IF NOT EXISTS orders (
          id SERIAL PRIMARY KEY,
          token_number INTEGER NOT NULL,
          customer_name TEXT NOT NULL,
          customer_phone TEXT NOT NULL DEFAULT '',
          order_type TEXT NOT NULL DEFAULT 'dine_in',
          payment_method TEXT NOT NULL DEFAULT 'upi',
          payment_status TEXT NOT NULL DEFAULT 'pending',
          kitchen_status TEXT NOT NULL DEFAULT 'awaiting_payment',
          total_price INTEGER NOT NULL,
          total_calories INTEGER NOT NULL DEFAULT 0,
          total_protein_g NUMERIC(6,1) NOT NULL DEFAULT 0,
          total_carbs_g NUMERIC(6,1) NOT NULL DEFAULT 0,
          total_fats_g NUMERIC(6,1) NOT NULL DEFAULT 0,
          notes TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          paid_at TIMESTAMPTZ,
          ready_at TIMESTAMPTZ
        );

        CREATE TABLE IF NOT EXISTS order_items (
          id SERIAL PRIMARY KEY,
          order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          menu_item_id INTEGER REFERENCES menu_items(id) ON DELETE SET NULL,
          item_name TEXT NOT NULL,
          quantity INTEGER NOT NULL,
          unit_price INTEGER NOT NULL,
          unit_calories INTEGER NOT NULL DEFAULT 0,
          unit_protein_g NUMERIC(6,1) NOT NULL DEFAULT 0,
          unit_carbs_g NUMERIC(6,1) NOT NULL DEFAULT 0,
          unit_fats_g NUMERIC(6,1) NOT NULL DEFAULT 0
        );
      `);

      await client.query(`
        INSERT INTO shop_settings (id, shop_name, upi_id, upi_payee_name)
        VALUES (1, 'IronBite Kitchen', 'ironbite@okaxis', 'IronBite Kitchen')
        ON CONFLICT (id) DO NOTHING;
      `);

      const { rows } = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM menu_items;`
      );
      if (Number(rows[0]?.count ?? 0) === 0) {
        for (const item of SEED_MENU_ITEMS) {
          await client.query(
            `INSERT INTO menu_items
              (name, description, category, goal_tag, price, calories, protein_g, carbs_g, fats_g, prep_time_min, is_veg)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11);`,
            [
              item.name,
              item.description,
              item.category,
              item.goal_tag,
              item.price,
              item.calories,
              item.protein_g,
              item.carbs_g,
              item.fats_g,
              item.prep_time_min,
              item.is_veg,
            ]
          );
        }
      }

      initialized = true;
    } finally {
      client.release();
    }
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}
