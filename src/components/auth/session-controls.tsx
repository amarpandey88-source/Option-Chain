"use client";

import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";

export function SessionControls() {
  const [authenticated, setAuthenticated] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then(response => response.json())
      .then(body => { if (active) setAuthenticated(Boolean(body.authenticated)); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      window.location.replace("/login");
    }
  }

  if (!authenticated) return null;

  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className="fixed bottom-4 right-4 z-[100] inline-flex h-10 items-center gap-2 rounded-full border border-[#334155] bg-[#101a27]/95 px-4 text-xs font-semibold text-slate-200 shadow-xl backdrop-blur hover:border-cyan-700 hover:text-white disabled:opacity-60"
      aria-label="Sign out of Option Chain Pulse"
    >
      <LogOut className="h-3.5 w-3.5" /> {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}
