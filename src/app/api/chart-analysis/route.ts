import { NextRequest, NextResponse } from "next/server";
import { getBrokerConfig, getConfiguredBroker, isBrokerConfigured, generateSnapshotBroker } from "@/lib/broker-adapter";
import { fetchFyersAgentMarketData } from "@/lib/fyers-market-data";
import { analyzeTradeAgent } from "@/lib/trade-agent-engine";
import type { Symbol } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  return values.reduce<number[]>((out, value, i) => {
    out.push(i === 0 ? value : value * k + out[i - 1] * (1 - k));
    return out;
  }, []);
}
function rsi(values: number[], period = 14): number {
  if (values.length <= period) return 50;
  let gain = 0, loss = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d; else loss -= d;
  }
  if (!loss) return 100;
  return 100 - 100 / (1 + gain / loss);
}
function pattern(c: {open:number;high:number;low:number;close:number}[]) {
  if (c.length < 2) return "No clear pattern";
  const x = c[c.length - 1], body = Math.abs(x.close - x.open), range = Math.max(x.high - x.low, 0.0001);
  const upper = x.high - Math.max(x.open, x.close), lower = Math.min(x.open, x.close) - x.low;
  if (body / range < .12) return "Doji";
  if (lower > body * 2 && upper < body) return "Hammer";
  if (upper > body * 2 && lower < body) return "Shooting Star";
  const p = c[c.length - 2];
  if (x.close > x.open && p.close < p.open && x.open <= p.close && x.close >= p.open) return "Bullish Engulfing";
  if (x.close < x.open && p.close > p.open && x.open >= p.close && x.close <= p.open) return "Bearish Engulfing";
  return "No clear pattern";
}
export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol") as Symbol | null;
  const timeframe = req.nextUrl.searchParams.get("timeframe") === "3" ? "3" : "5";
  const noStore = { "Cache-Control": "no-store, no-cache, must-revalidate" };
  if (!symbol || !["NIFTY","BANKNIFTY","SENSEX"].includes(symbol)) return NextResponse.json({message:"Invalid index."},{status:400,headers:noStore});
  if (!isBrokerConfigured() || getConfiguredBroker() !== "fyers") return NextResponse.json({message:"Connect FYERS to load verified chart candles."},{status:400,headers:noStore});
  try {
    const cfg = getBrokerConfig();
    const [market, snapshot] = await Promise.all([
      fetchFyersAgentMarketData(symbol, cfg.fyers.appId, cfg.fyers.accessToken),
      generateSnapshotBroker(symbol),
    ]);
    const candles = timeframe === "3" ? market.candles3m : market.candles5m;
    const closes = candles.map(x => x.close);
    const fast = ema(closes,9), slow = ema(closes,21);
    const recent = candles.slice(-60);
    const highs = recent.map(x=>x.high), lows = recent.map(x=>x.low);
    const support = Math.min(...lows), resistance = Math.max(...highs);
    const last = candles[candles.length-1];
    const agent = analyzeTradeAgent(snapshot, market);
    return NextResponse.json({
      symbol, timeframe, spot:market.spot, updatedAt:market.updatedAt,
      candles:recent.map((c,i)=>({...c,ema9:fast[closes.length-recent.length+i],ema21:slow[closes.length-recent.length+i]})),
      indicators:{ema9:fast[fast.length-1],ema21:slow[slow.length-1],rsi:rsi(closes),vwap:candles.reduce((s,c)=>s+c.close*c.volume,0)/Math.max(1,candles.reduce((s,c)=>s+c.volume,0)),support,resistance,pattern:pattern(candles)},
      confirmation:{action:agent.action,confidence:agent.confidence,status:agent.status,pcr:agent.pcr,smartFlow:agent.smartFlow,reasons:agent.reasons,blockers:agent.blockers},
      lastCandle:last,
      execution:"SIGNAL_ONLY",
    },{headers:noStore});
  } catch (error) {
    return NextResponse.json({message:error instanceof Error?error.message:"Chart analysis unavailable."},{status:503,headers:noStore});
  }
}
