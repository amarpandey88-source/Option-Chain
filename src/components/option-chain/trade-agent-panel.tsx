"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAlertConfig } from "@/components/option-chain/alert-manager";
import { useAlertSound } from "@/hooks/use-alert-sound";
import type { AgentTimeframeRead, TradeAgentResult } from "@/lib/trade-agent-engine";
import {
  Activity,
  Bell,
  BellRing,
  Bot,
  CheckCircle2,
  Clock3,
  RefreshCw,
  ShieldCheck,
  Volume2,
} from "lucide-react";

interface AgentResponse {
  mode: string;
  execution: string;
  dataSource: string;
  timeframes: string[];
  scannedAt: string;
  refreshIntervalSeconds: number;
  realOrdersEnabled: false;
  results: TradeAgentResult[];
}

async function fetchAgent(): Promise<AgentResponse> {
  const response = await fetch("/api/trade-agent", { cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || body.error || "AI Trade Agent scan failed.");
  return body as AgentResponse;
}

function formatPrice(value: number) {
  return Number.isFinite(value) ? value.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : "—";
}

function TimeframeTile({ read }: { read: AgentTimeframeRead | null }) {
  if (!read) {
    return <div className="rounded-lg border border-[#263240] bg-[#0a0e14] p-3 text-xs text-slate-500">Candle data unavailable</div>;
  }
  const bullish = read.signal === "BUY CE";
  const bearish = read.signal === "BUY PE";
  return (
    <div className="rounded-lg border border-[#263240] bg-[#0a0e14] p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-300">{read.timeframe.toUpperCase()}</span>
        <Badge variant="outline" className={bullish ? "border-emerald-700/50 bg-emerald-500/10 text-emerald-400" : bearish ? "border-rose-700/50 bg-rose-500/10 text-rose-400" : "border-amber-700/50 bg-amber-500/10 text-amber-400"}>
          {read.signal}
        </Badge>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div><div className="text-[10px] text-slate-500">RSI</div><div className="font-mono text-slate-200">{read.rsi}</div></div>
        <div><div className="text-[10px] text-slate-500">Momentum</div><div className={"font-mono " + (read.momentumPct >= 0 ? "text-emerald-400" : "text-rose-400")}>{read.momentumPct > 0 ? "+" : ""}{read.momentumPct}%</div></div>
        <div><div className="text-[10px] text-slate-500">EMA 9 / 21</div><div className="font-mono text-slate-200">{formatPrice(read.ema9)} / {formatPrice(read.ema21)}</div></div>
        <div><div className="text-[10px] text-slate-500">VWAP</div><div className="font-mono text-slate-200">{read.vwap == null ? "N/A" : formatPrice(read.vwap)}</div></div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge variant="outline" className="border-[#263240] text-slate-400">{read.trend}</Badge>
        <Badge variant="outline" className="border-[#263240] text-slate-400">VWAP {read.vwapBias}</Badge>
        <Badge variant="outline" className="border-[#263240] text-slate-400">Vol {read.volumeRatio}x</Badge>
      </div>
      <div className="space-y-1">
        {read.reasons.slice(0, 3).map((reason, i) => <p key={i} className="text-[10px] text-slate-500">• {reason}</p>)}
      </div>
    </div>
  );
}

function IndexCard({
  result,
  onPaperTrade,
  saving,
}: {
  result: TradeAgentResult;
  onPaperTrade: (result: TradeAgentResult) => void;
  saving: boolean;
}) {
  const bull = result.action === "BUY CE";
  const bear = result.action === "BUY PE";
  const actionClass = bull
    ? "border-emerald-700/50 bg-emerald-500/10 text-emerald-300"
    : bear
      ? "border-rose-700/50 bg-rose-500/10 text-rose-300"
      : "border-amber-700/50 bg-amber-500/10 text-amber-300";

  return (
    <Card className="border-[#1c2530] bg-[#0f1620] p-4 text-slate-100 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-sm font-bold tracking-wide">{result.symbol}</div>
          <div className="mt-1 font-mono text-xl font-semibold">{result.spot > 0 ? formatPrice(result.spot) : "—"}</div>
          <div className="text-[10px] text-slate-500">Spot · PCR {result.pcr ? result.pcr.toFixed(2) : "—"} · {result.regime}</div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <Badge variant="outline" className={actionClass}>{result.action}</Badge>
          <span className="font-mono text-xs text-slate-400">{result.confidence}% confidence</span>
          <Badge variant="outline" className={result.status === "READY" ? "border-emerald-700/50 text-emerald-400" : result.status === "ERROR" ? "border-rose-700/50 text-rose-400" : "border-amber-700/50 text-amber-400"}>{result.status}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-[#0a0e14] px-3 py-2"><div className="text-[10px] text-slate-500">Bull Score</div><div className="font-mono text-lg text-emerald-400">{result.bullishScore}/100</div></div>
        <div className="rounded-lg bg-[#0a0e14] px-3 py-2"><div className="text-[10px] text-slate-500">Bear Score</div><div className="font-mono text-lg text-rose-400">{result.bearishScore}/100</div></div>
      </div>

      <div className="grid grid-cols-1 gap-2">
        <TimeframeTile read={result.signal3m} />
        <TimeframeTile read={result.signal5m} />
      </div>

      {result.tradePlan ? (
        <div className="rounded-lg border border-cyan-800/40 bg-cyan-950/10 p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-cyan-200">Paper Trade Plan · {result.tradePlan.strike} {result.tradePlan.optionType}</div>
            <Badge variant="outline" className="border-cyan-800/50 text-cyan-300">FYERS LTP</Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <PriceCell label="Entry Premium" value={result.tradePlan.entryPremium} color="text-cyan-300" />
            <PriceCell label="Stop Loss" value={result.tradePlan.stopLoss} color="text-rose-400" />
            <PriceCell label="Target 1" value={result.tradePlan.target1} color="text-emerald-400" />
            <PriceCell label="Target 2" value={result.tradePlan.target2} color="text-emerald-400" />
            <PriceCell label="Target 3" value={result.tradePlan.target3} color="text-emerald-400" />
            <PriceCell label="Risk : Reward" value={result.tradePlan.riskReward} color="text-slate-200" />
          </div>
          <div className="text-[10px] text-slate-500">Option volume: {result.tradePlan.volume.toLocaleString("en-IN")} · Expiry: {result.tradePlan.expiry}</div>
          <Button size="sm" className="w-full bg-cyan-700 text-white hover:bg-cyan-600" onClick={() => onPaperTrade(result)} disabled={saving}>
            {saving ? "Saving paper trade…" : "Record Paper Trade in Journal"}
          </Button>
        </div>
      ) : (
        <div className="rounded-lg border border-[#263240] bg-[#0a0e14] p-3">
          <div className="text-xs font-semibold text-slate-300">No paper entry plan</div>
          <p className="mt-1 text-[11px] text-slate-500">The Agent will show an entry plan only after the 3m + 5m signal, live OI and data-quality checks agree.</p>
        </div>
      )}

      {result.blockers.length > 0 && (
        <div className="rounded-lg border border-amber-800/40 bg-amber-950/15 p-3">
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300">Why the Agent is waiting</div>
          <ul className="space-y-1">{result.blockers.map((item, i) => <li key={i} className="text-[11px] text-amber-100/70">• {item}</li>)}</ul>
        </div>
      )}
      {result.error && <p className="text-[11px] text-rose-400">{result.error}</p>}
      {result.reasons.length > 0 && (
        <div className="border-t border-[#263240] pt-3">
          <div className="mb-1 text-[10px] uppercase tracking-wider text-slate-500">Signal reasoning</div>
          {result.reasons.map((item, i) => <p key={i} className="text-[11px] text-slate-400">• {item}</p>)}
        </div>
      )}
    </Card>
  );
}

function PriceCell({ label, value, color }: { label: string; value: number; color: string }) {
  return <div className="rounded-md bg-[#0a0e14] px-2.5 py-2"><div className="text-[9px] uppercase tracking-wider text-slate-500">{label}</div><div className={"mt-0.5 font-mono text-sm font-semibold " + color}>{formatPrice(value)}</div></div>;
}

export function TradeAgentPanel() {
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["trade-agent", "fyers", "3m", "5m"],
    queryFn: fetchAgent,
    refetchInterval: 60_000,
    refetchIntervalInBackground: true,
    staleTime: 20_000,
    retry: 1,
  });
  const [alertConfig] = useAlertConfig();
  const { play: playAlert } = useAlertSound(alertConfig.soundEnabled);
  const [savingSymbol, setSavingSymbol] = useState<string | null>(null);
  const previousSignalRef = useRef<Record<string, string>>({});
  const lastAlertAtRef = useRef<Record<string, number>>({});
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">("unsupported");

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    setNotificationPermission(Notification.permission);
  }, []);

  useEffect(() => {
    if (!data?.results || !alertConfig.enabled) return;
    for (const result of data.results) {
      const plan = result.tradePlan;
      const key = result.action + ":" + (plan?.strike ?? "");
      const previous = previousSignalRef.current[result.symbol];
      previousSignalRef.current[result.symbol] = key;
      if (!previous || previous === key || !plan || result.status !== "READY") continue;
      if (result.confidence < alertConfig.threshold) continue;
      if (result.action === "BUY CE" && !alertConfig.alertOnBull) continue;
      if (result.action === "BUY PE" && !alertConfig.alertOnBear) continue;
      const now = Date.now();
      if (now - (lastAlertAtRef.current[result.symbol] ?? 0) < alertConfig.cooldownSec * 1000) continue;
      lastAlertAtRef.current[result.symbol] = now;
      const message = result.symbol + " " + result.action + " " + plan.strike + " " + plan.optionType;
      const detail = "Entry ₹" + plan.entryPremium + " · SL ₹" + plan.stopLoss + " · T1 ₹" + plan.target1 + " · Confidence " + result.confidence + "%";
      toast.success("AI Trade Agent: " + message, { description: detail, duration: 9000 });
      if (alertConfig.soundEnabled) playAlert(result.action === "BUY CE" ? "bull" : "bear");
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const spoken = new SpeechSynthesisUtterance(message + ". Entry " + plan.entryPremium + ". Stop loss " + plan.stopLoss + ". Target one " + plan.target1);
        spoken.lang = "en-IN";
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(spoken);
      }
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
        new Notification("Option Chain Pulse · " + message, { body: detail });
      }
      fetch("/api/telegram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "🔔 <b>AI Trade Agent</b>\n" + message + "\nEntry: ₹" + plan.entryPremium + " | SL: ₹" + plan.stopLoss + " | T1: ₹" + plan.target1 + "\nConfidence: " + result.confidence + "%\nPaper trading guidance only — no live order placed." }),
      }).catch(() => {});
    }
  }, [data, alertConfig, playAlert]);

  async function enableDesktopNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotificationPermission("unsupported");
      toast.error("Desktop notifications are not supported in this environment.");
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission === "granted") toast.success("Desktop alerts enabled.");
  }

  async function recordPaperTrade(result: TradeAgentResult) {
    const plan = result.tradePlan;
    if (!plan || (result.action !== "BUY CE" && result.action !== "BUY PE") || result.status !== "READY") return;
    setSavingSymbol(result.symbol);
    try {
      const response = await fetch("/api/trade-journal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Use the completed 3m/5m candle pair as the signal identity. The
          // same setup viewed from PC and Android therefore shares one
          // journal ID instead of creating duplicate paper entries.
          alertId: [
            "agent-paper",
            result.symbol,
            result.action.replace(/\\s+/g, ""),
            plan.optionType,
            plan.strike,
            plan.expiry.replace(/-/g, ""),
            result.signal3m?.candleAt ? String(Date.parse(result.signal3m.candleAt)) : "missing3m",
            result.signal5m?.candleAt ? String(Date.parse(result.signal5m.candleAt)) : "missing5m",
          ].join("-"),
          symbol: result.symbol,
          action: result.action,
          optionType: plan.optionType,
          strike: plan.strike,
          entryPremium: plan.entryPremium,
          stopLoss: plan.stopLoss,
          target1: plan.target1,
          target2: plan.target2,
          target3: plan.target3,
          entrySpot: result.spot,
          confidence: result.confidence,
          sentiment: result.action === "BUY CE" ? "BULLISH" : "BEARISH",
          dataSource: "broker-fyers-ai-agent-paper",
          expiryDate: plan.expiry,
          regime: result.regime,
          smartFactors: { score3m: result.signal3m?.score, score5m: result.signal5m?.score, pcr: result.pcr, smartFlow: result.smartFlow },
          rationale: result.reasons.concat(result.blockers).join(" | "),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Could not record the paper trade.");
      if (body.duplicate) {
        toast("This paper signal is already in the Journal", { description: "It was recorded from this or another device. No duplicate entry was added." });
      } else {
        toast.success("Paper trade saved to Trade Journal", { description: result.symbol + " " + result.action + " " + plan.strike + " · No FYERS order was placed." });
      }
    } catch (err) {
      toast.error("Paper trade could not be saved", { description: err instanceof Error ? err.message : String(err) });
    } finally {
      setSavingSymbol(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#263240] bg-[#0f1620] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-800/50 bg-cyan-500/10"><Bot className="h-5 w-5 text-cyan-300" /></div>
          <div>
            <div className="flex items-center gap-2"><h2 className="text-sm font-bold text-slate-100">AI Trade Agent</h2><Badge variant="outline" className="border-emerald-700/50 text-emerald-400">PAPER ONLY</Badge></div>
            <p className="text-[11px] text-slate-500">SENSEX · NIFTY · BANKNIFTY | 3-minute + 5-minute | FYERS real data</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={enableDesktopNotifications} className="border-[#344150] bg-[#0a0e14] text-slate-300 hover:bg-[#1a2230]">
            {notificationPermission === "granted" ? <BellRing className="mr-1.5 h-3.5 w-3.5" /> : <Bell className="mr-1.5 h-3.5 w-3.5" />}
            {notificationPermission === "granted" ? "Desktop alerts ON" : "Enable desktop alerts"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="border-[#344150] bg-[#0a0e14] text-slate-300 hover:bg-[#1a2230]">
            <RefreshCw className={"mr-1.5 h-3.5 w-3.5 " + (isFetching ? "animate-spin" : "")} />Scan now
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1"><Activity className="h-3.5 w-3.5 text-cyan-400" /> Auto scan every 60 seconds</span>
        <span className="inline-flex items-center gap-1"><Volume2 className="h-3.5 w-3.5 text-cyan-400" /> Sound + in-app + desktop + Telegram (when configured)</span>
        <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Live order placement disabled</span>
        {data?.scannedAt && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> Last scan {new Date(data.scannedAt).toLocaleTimeString("en-IN", { hour12: false })}</span>}
      </div>

      {isLoading && <Card className="border-[#263240] bg-[#0f1620] p-6 text-sm text-slate-400">Connecting to FYERS and scanning the three indices…</Card>}
      {error && <Card className="border-rose-800/50 bg-rose-950/10 p-4 text-sm text-rose-300">{error instanceof Error ? error.message : "Trade Agent data unavailable."}<p className="mt-1 text-xs text-slate-500">Connect FYERS from API Keys and switch the data source to Broker. The Agent never falls back to estimated option-chain data.</p></Card>}
      {data?.results && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
          {data.results.map(result => (
            <IndexCard key={result.symbol} result={result} onPaperTrade={recordPaperTrade} saving={savingSymbol === result.symbol} />
          ))}
        </div>
      )}
      <div className="rounded-lg border border-emerald-800/30 bg-emerald-950/10 p-3 text-[11px] text-emerald-100/70">
        <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-400" />
        Safety: this Agent only analyzes data and records a paper trade after you click the button. It does not call FYERS order-placement APIs.
      </div>
      <div className="text-[10px] text-slate-600">Technical signals are decision-support only, may be wrong or delayed, and do not guarantee outcomes. Verify live option spread and price before recording a simulated entry.</div>
    </section>
  );
}
