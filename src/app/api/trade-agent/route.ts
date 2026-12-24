import { NextResponse } from "next/server";
import {
  generateSnapshotBroker,
  getBrokerConfig,
  getConfiguredBroker,
  isBrokerConfigured,
} from "@/lib/broker-adapter";
import { fetchFyersAgentMarketData } from "@/lib/fyers-market-data";
import { analyzeTradeAgent, type TradeAgentResult } from "@/lib/trade-agent-engine";
import type { Symbol } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 60;

const WATCH_SYMBOLS: Symbol[] = ["SENSEX", "NIFTY", "BANKNIFTY"];

function errorResult(symbol: Symbol, error: unknown): TradeAgentResult {
  return {
    symbol,
    status: "ERROR",
    action: "WAIT",
    confidence: 0,
    bullishScore: 50,
    bearishScore: 50,
    spot: 0,
    updatedAt: new Date().toISOString(),
    pcr: 0,
    smartFlow: 0,
    smartFlowAvailable: false,
    regime: "UNKNOWN",
    signal3m: null,
    signal5m: null,
    tradePlan: null,
    reasons: [],
    blockers: ["Real FYERS market data could not be verified."],
    error: error instanceof Error ? error.message : String(error),
  };
}

export async function GET() {
  const noStore = { "Cache-Control": "no-store, no-cache, must-revalidate" };

  if (!isBrokerConfigured()) {
    return NextResponse.json(
      { error: "FYERS_NOT_CONFIGURED", message: "Connect FYERS in API Keys before using the AI Trade Agent.", results: [] },
      { status: 400, headers: noStore },
    );
  }

  if (getConfiguredBroker() !== "fyers") {
    return NextResponse.json(
      { error: "FYERS_REQUIRED", message: "The 3m/5m AI Trade Agent currently requires the FYERS broker connection for verified index candles.", results: [] },
      { status: 400, headers: noStore },
    );
  }

  const cfg = getBrokerConfig();
  const results: TradeAgentResult[] = [];

  // Scan sequentially to stay inside FYERS historical-data rate limits.
  // No order API is called here; this route only returns analysis and a plan.
  for (const symbol of WATCH_SYMBOLS) {
    try {
      const [snapshot, market] = await Promise.all([
        generateSnapshotBroker(symbol),
        fetchFyersAgentMarketData(symbol, cfg.fyers.appId, cfg.fyers.accessToken),
      ]);
      results.push(analyzeTradeAgent(snapshot, market));
    } catch (error) {
      console.error("[trade-agent] scan failed for " + symbol + ":", error);
      results.push(errorResult(symbol, error));
    }
  }

  return NextResponse.json(
    {
      mode: "SIGNAL_AND_GUIDANCE",
      execution: "PAPER_ONLY",
      dataSource: "FYERS_REAL",
      timeframes: ["3min", "5min"],
      scannedAt: new Date().toISOString(),
      refreshIntervalSeconds: 60,
      realOrdersEnabled: false,
      results,
    },
    { headers: noStore },
  );
}
