export type GoalTag = "high_protein" | "fat_loss" | "muscle_gain" | "balanced";

export type OrderType = "dine_in" | "takeaway";
export type PaymentMethod = "upi" | "cash";
export type PaymentStatus = "pending" | "paid" | "cancelled";
export type KitchenStatus =
  | "awaiting_payment"
  | "queued"
  | "preparing"
  | "ready"
  | "completed"
  | "cancelled";

export interface ShopSettings {
  id: number;
  shop_name: string;
  upi_id: string;
  upi_payee_name: string;
  static_qr_url: string;
  updated_at: string;
}

export interface MenuItem {
  id: number;
  name: string;
  description: string;
  category: string;
  goal_tag: GoalTag;
  price: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  prep_time_min: number;
  is_veg: boolean;
  is_available: boolean;
  is_popular: boolean;
  image_url: string;
  created_at: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  menu_item_id: number | null;
  item_name: string;
  quantity: number;
  unit_price: number;
  unit_calories: number;
  unit_protein_g: number;
  unit_carbs_g: number;
  unit_fats_g: number;
}

export interface Order {
  id: number;
  token_number: number;
  customer_name: string;
  customer_phone: string;
  order_type: OrderType;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  kitchen_status: KitchenStatus;
  total_price: number;
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fats_g: number;
  notes: string;
  created_at: string;
  paid_at: string | null;
  ready_at: string | null;
  items: OrderItem[];
}

export const GOAL_LABELS: Record<GoalTag, { label: string; badge: string }> = {
  high_protein: { label: "High Protein", badge: "Protein Focus" },
  fat_loss: { label: "Fat Loss", badge: "Low Cal / Cut" },
  muscle_gain: { label: "Muscle Gain", badge: "Bulk / Energy" },
  balanced: { label: "Balanced", badge: "Clean Fuel" },
};

export function formatOrderType(type: OrderType): string {
  return type === "dine_in" ? "Eat Here" : "Parcel (Take Home)";
}
