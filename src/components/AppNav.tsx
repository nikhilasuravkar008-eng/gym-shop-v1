"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const STAFF_NAV_ITEMS = [
  { href: "/", label: "Customer Menu" },
  { href: "/cashier", label: "Cashier" },
  { href: "/kitchen", label: "Kitchen" },
  { href: "/admin", label: "Admin" },
];

export function AppNav({ shopName = "IronBite Kitchen" }: { shopName?: string }) {
  const pathname = usePathname();
  const isCustomerPage = pathname === "/";

  return (
    <header className="app-nav">
      <div className="app-nav-inner">
        <Link href="/" className="brand">
          <span className="brand-badge">IB</span>
          <span>{shopName}</span>
        </Link>

        {!isCustomerPage && (
          <nav className="nav-links" aria-label="Staff navigation">
            {STAFF_NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-link ${active ? "active" : ""}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </header>
  );
}
