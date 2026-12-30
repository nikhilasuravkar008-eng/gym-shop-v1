# Gym Food Ordering & Business Management — Project Status

**Last Updated:** 2026-12-30  
**Target Use Case:** In-shop gym food ordering & kitchen/business management for an outlet in India (village/small-town friendly, simple UX, ₹0 running cost on free tiers).

---

## 1. Tech Stack & Key Files

- **Framework:** Next.js `16.5.3` (App Router, TypeScript)
- **Styling:** Plain CSS (`src/app/globals.css`, no Tailwind)
- **Database:** PostgreSQL on **Neon** (`pg` driver in `src/lib/db.ts`, schema/seeding in `src/lib/schema.ts`)
- **Environment:** `.env.local` (contains `DATABASE_URL`; ignored by `.gitignore`)
- **Local Network Dev Config:** `next.config.ts` includes `allowedDevOrigins: ["192.168.0.114"]` so phones on the same Wi-Fi can load the dev server.

### Routes & Pages
- `/` (`src/app/page.tsx` → `src/components/CustomerOrderView.tsx`) — Customer menu, macro cart, checkout, and live Token `#` order tracker.
- `/cashier` (`src/app/cashier/page.tsx`) — Cashier counter: confirm pending UPI/Cash orders, cancel orders, or create manual Cash/Counter orders.
- `/kitchen` (`src/app/kitchen/page.tsx`) — Kitchen Display Screen (KDS): shows paid orders (`New Order` → `Preparing` → `Ready for Pickup` → `Completed`).
- `/admin` (`src/app/admin/page.tsx`) — Business dashboard: daily & all-time revenue (`₹`), UPI vs. Cash split, top-selling items, Shop & UPI settings, Add Menu Item (with photo upload), Recent Orders, and collapsible Current Menu at the bottom.

### API Endpoints
- `GET / POST /api/menu` — List/create menu items
- `PATCH / DELETE /api/menu/[id]` — Update/toggle stock/toggle popular/delete menu items
- `GET / POST /api/orders` — List orders (`scope=cashier|kitchen|all`) & place new orders with daily IST `token_number` (`#101+`)
- `GET / PATCH /api/orders/[id]` — Track single order or update payment/kitchen status
- `GET / PATCH /api/settings` — Read/update `shop_settings`
- `GET /api/reports` — Today's & all-time revenue/order summary and top items
- `GET /api/upi-qr` — Generates UPI QR data URL (currently unused in customer checkout since switching to counter-scan flow)

---

## 2. What Has Been Done & Updated

- **Core End-to-End Flow:**
  - Customer browses menu by fitness goal (**High Protein**, **Fat Loss**, **Muscle Gain**, **Balanced**) + **Veg Only** filter.
  - Every item shows **Protein (g)**, **Calories (kcal)**, **Carbs (g)**, **Fats (g)**, prep time, and `₹` price.
  - Sticky cart bar calculates total `₹` and total meal macros live.
  - Checkout requires **Name** (Phone optional), **Eat Here / Parcel (Take Home)** selection, **UPI at Counter / Cash at Counter** selection, and optional kitchen notes.
  - Generates daily resetting **Token `#`** (`#101`, `#102`, ... in `Asia/Kolkata` timezone) and tracks live status via 3-second polling (auto-clears on `404` if an order is deleted).
- **Food Photos & Popular Tags:**
  - Added `image_url` and `is_popular` columns to `menu_items`.
  - `/admin` supports uploading food photos from phone/PC (auto-resized in browser via `<canvas>`) and toggling **★ Popular**.
- **Sound Alerts (`src/lib/sound.ts`):**
  - Plays a chime (`playDing`) on `/cashier` and `/kitchen` when new orders arrive (with **🔔 Sound On / 🔕 Muted** toggle).
  - Plays a 2-tone chime + mobile vibration on the customer's phone when their order turns **Ready**.
- **Staff Separation & PIN (`src/components/AppNav.tsx`, `src/components/StaffPinGate.tsx`):**
  - Customer view (`/`) hides `Cashier`, `Kitchen`, and `Admin` navigation links.
  - `/cashier`, `/kitchen`, and `/admin` are gated behind a 4-digit Staff PIN (default `1234`, configurable via `NEXT_PUBLIC_STAFF_PIN`).
- **Admin Safety Updates:**
  - **Current Menu** moved to the bottom of `/admin` and collapsed by default (`Show Menu` / `Hide Menu`), with a `window.confirm` prompt before deleting items.

---

## 3. Pending / Remaining Work

### Before Shop Launch
1. **Real Menu & Branding:** Replace `"IronBite Kitchen"` and the sample menu items in `/admin` with your actual shop name, dishes, prices (`₹`), macros, and food photos.
2. **UI / Visual Polish:** Customize colors, theme, or layout if you want a different look before launch.
3. **Database Speed & Free-Tier Optimization (Recommended):**
   - Switch from raw TCP `pg` to **`@neondatabase/serverless`** (HTTPS) to avoid `ETIMEDOUT` / `ECONNRESET` delays on port `5432` when Neon wakes from sleep.
   - Pause polling when browser tabs are hidden (`document.hidden`) and/or increase polling interval (e.g., 5–8s) so Neon can sleep when idle and not burn free monthly compute hours.
4. **Online Deployment (Free Tier):**
   - Deploy to **Vercel** (free Hobby plan) with `DATABASE_URL` and `NEXT_PUBLIC_STAFF_PIN` set in Vercel Environment Variables so customers on **4G/5G mobile data** can scan and order.
   - Generate and print a **Shop QR code** pointing to the live Vercel URL.
5. **Security Hardening:**
   - Change `NEXT_PUBLIC_STAFF_PIN` from `1234` to a private PIN before going live (and optionally enforce staff auth on `/api/menu`, `/api/settings`, `/api/reports` on the server).

### Future Upgrades (Optional, Later)
- **Automated UPI Gateway:** Integrate Razorpay / Cashfree / PhonePe PG for 1-tap UPI app checkout with automatic webhook confirmation (removes manual cashier confirmation).
- **Reset Test Orders Button:** Add a button in `/admin` to clear test orders without running terminal commands.
- **Add-ons / Meal Plans:** Extra protein add-ons or weekly/monthly gym meal subscriptions.

---

## 4. Important Notes & Troubleshooting

- **Why "Open UPI App" (`upi://pay`) is NOT used right now:** Indian UPI apps (GPay/PhonePe/Paytm) block unsigned `upi://pay` browser links with pre-filled amounts unless triggered by a registered Payment Gateway. For ₹0 fees, customers pay at the counter (scanning your physical QR standee or paying Cash) and show their **Token `#`** to the cashier.
- **Neon Sleep / Slow First Load:** Neon's free compute sleeps after ~5 minutes of inactivity. The first request after sleep can take a few seconds (or hit a TCP timeout with `pg` on some Wi-Fi networks); subsequent requests run in ~100–300ms.
- **Close Staff Tabs When Done:** Leaving `/cashier` or `/kitchen` open 24/7 polls Neon every 3 seconds and keeps the free database awake. Close those tabs when the shop is closed.
- **How to Clear All Test Orders (Keep Menu & Settings):**
  ```powershell
  node --env-file=.env.local -e "const { Pool } = require('pg'); const p = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } }); p.query('TRUNCATE TABLE order_items, orders RESTART IDENTITY CASCADE').then(() => { console.log('ORDERS CLEARED'); return p.end(); });"
  ```
  Then clear browser `localStorage` (`gym_food_active_order_id`) or open an Incognito tab.
- **Local Dev Command:**
  ```powershell
  npm run dev
  ```
  *(If your PC's local Wi-Fi IP changes from `192.168.0.114`, update `allowedDevOrigins` in `next.config.ts`.)*
