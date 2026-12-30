import type { MenuItem, Order, OrderItem } from "./types";

export function normalizeMenuItem(row: Record<string, unknown>): MenuItem {
  return {
    id: Number(row.id),
    name: String(row.name),
    description: String(row.description ?? ""),
    category: String(row.category ?? "Bowls"),
    goal_tag: (row.goal_tag as MenuItem["goal_tag"]) ?? "high_protein",
    price: Number(row.price),
    calories: Number(row.calories),
    protein_g: Number(row.protein_g),
    carbs_g: Number(row.carbs_g),
    fats_g: Number(row.fats_g),
    prep_time_min: Number(row.prep_time_min),
    is_veg: Boolean(row.is_veg),
    is_available: Boolean(row.is_available),
    is_popular: Boolean(row.is_popular),
    image_url: String(row.image_url ?? ""),
    created_at: String(row.created_at),
  };
}

export function normalizeOrderItem(row: Record<string, unknown>): OrderItem {
  return {
    id: Number(row.id),
    order_id: Number(row.order_id),
    menu_item_id: row.menu_item_id === null ? null : Number(row.menu_item_id),
    item_name: String(row.item_name),
    quantity: Number(row.quantity),
    unit_price: Number(row.unit_price),
    unit_calories: Number(row.unit_calories),
    unit_protein_g: Number(row.unit_protein_g),
    unit_carbs_g: Number(row.unit_carbs_g),
    unit_fats_g: Number(row.unit_fats_g),
  };
}

export function normalizeOrder(
  row: Record<string, unknown>,
  items: OrderItem[] = []
): Order {
  return {
    id: Number(row.id),
    token_number: Number(row.token_number),
    customer_name: String(row.customer_name),
    customer_phone: String(row.customer_phone ?? ""),
    order_type: (row.order_type as Order["order_type"]) ?? "dine_in",
    payment_method: (row.payment_method as Order["payment_method"]) ?? "upi",
    payment_status: (row.payment_status as Order["payment_status"]) ?? "pending",
    kitchen_status:
      (row.kitchen_status as Order["kitchen_status"]) ?? "awaiting_payment",
    total_price: Number(row.total_price),
    total_calories: Number(row.total_calories),
    total_protein_g: Number(row.total_protein_g),
    total_carbs_g: Number(row.total_carbs_g),
    total_fats_g: Number(row.total_fats_g),
    notes: String(row.notes ?? ""),
    created_at: String(row.created_at),
    paid_at: row.paid_at ? String(row.paid_at) : null,
    ready_at: row.ready_at ? String(row.ready_at) : null,
    items,
  };
}

export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}): string {
  const search = new URLSearchParams({
    pa: params.upiId,
    pn: params.payeeName,
    am: String(params.amount),
    cu: "INR",
    tn: params.note ?? "Gym Food Order",
  });
  return `upi://pay?${search.toString()}`;
}
