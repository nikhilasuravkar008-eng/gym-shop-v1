"use client";

import { useEffect, useState } from "react";

const DEFAULT_PIN = process.env.NEXT_PUBLIC_STAFF_PIN || "1234";
const STORAGE_KEY = "gym_food_staff_unlocked";

export function StaffPinGate({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [checked, setChecked] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const saved = window.sessionStorage.getItem(STORAGE_KEY);
    if (saved === "true") {
      Promise.resolve().then(() => setUnlocked(true));
    }
    Promise.resolve().then(() => setChecked(true));
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pin.trim() === DEFAULT_PIN) {
      window.sessionStorage.setItem(STORAGE_KEY, "true");
      setUnlocked(true);
      setError("");
    } else {
      setError("Incorrect PIN. Try again.");
    }
  }

  if (!checked) {
    return null;
  }

  if (!unlocked) {
    return (
      <main className="container" style={{ maxWidth: 420, paddingTop: 60 }}>
        <div className="card">
          <h1 style={{ fontSize: "1.3rem", fontWeight: 800, marginBottom: 6 }}>
            Staff Access
          </h1>
          <p style={{ fontSize: "0.88rem", color: "var(--ink-muted)", marginBottom: 16 }}>
            Enter your 4-digit staff PIN to open Cashier, Kitchen, or Admin.
          </p>

          {error && <div className="alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="staff-pin">
                Staff PIN
              </label>
              <input
                id="staff-pin"
                className="input"
                type="password"
                inputMode="numeric"
                placeholder="Enter PIN (default: 1234)"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                autoFocus
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
              Unlock Staff View
            </button>
          </form>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
