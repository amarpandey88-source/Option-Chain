"use client";

import { useState, type FormEvent } from "react";
import { Activity, Eye, EyeOff, LockKeyhole, Loader2, ShieldCheck } from "lucide-react";

export function LoginForm() {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        cache: "no-store",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Login failed.");
      window.location.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
      setLoading(false);
    }
  }

  return (
    <main className="min-h-[100svh] flex items-center justify-center bg-[#080d13] px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex items-center justify-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl border border-cyan-700/40 bg-cyan-500/10">
            <Activity className="h-6 w-6 text-cyan-300" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-100">Option Chain Pulse</h1>
            <p className="text-xs text-slate-500">Secure device access</p>
          </div>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-[#243140] bg-[#0f1722] p-5 shadow-2xl">
          <div className="mb-5 flex items-center gap-2 text-sm font-semibold text-slate-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> Sign in to your trading workspace
          </div>
          <label htmlFor="ocp-password" className="mb-2 block text-xs font-medium text-slate-400">Shared access password</label>
          <div className="relative">
            <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="ocp-password"
              type={visible ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
              maxLength={256}
              placeholder="Enter your cloud password"
              className="h-12 w-full rounded-xl border border-[#304052] bg-[#080d13] pl-10 pr-11 text-base text-slate-100 outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-900/50"
            />
            <button type="button" onClick={() => setVisible(value => !value)} aria-label={visible ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:bg-[#1a2634] hover:text-slate-200">
              {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {error && <p role="alert" className="mt-3 rounded-lg border border-rose-900/60 bg-rose-950/30 px-3 py-2 text-xs text-rose-300">{error}</p>}
          <button type="submit" disabled={loading || !password} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 text-sm font-semibold text-white transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50">
            {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</> : "Sign in"}
          </button>
          <p className="mt-4 text-center text-[11px] leading-5 text-slate-500">One private workspace shared by your Windows PC and Android app.</p>
        </form>
      </div>
    </main>
  );
}
