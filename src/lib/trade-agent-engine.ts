import type { OptionChainSnapshot, Symbol, TradeAction } from "./types";
import type { Candle } from "./yahoo-adapter";
import {
  calcEma,
  calcRsi,
  computeGreeks,
  computeVWAP,
  pickEntryStrike,
  pickTradeLevels,
} from "./yahoo-adapter";
import { isPastNewEntryCutoff } from "./market-hours";
import { daysUntil, getDefaultExpiry } from "./expiry-utils";

export type AgentTimeframe = "3min" | "5min";

export interface AgentTimeframeRead {
  timeframe: AgentTimeframe;
  signal: TradeAction;
  score: number;
  trend: "UP" | "DOWN" | "FLAT";
  close: number;
  ema9: number;
  ema21: number;
  rsi: number;
  vwap: number | null;
  vwapBias: "ABOVE" | "BELOW" | "AT" | "UNAVAILABLE";
  momentumPct: number;
  volumeRatio: number;
  candleAt: string;
  reasons: string[];
}

export interface AgentTradePlan {
  action: "BUY CE" | "BUY PE";
  optionType: "CE" | "PE";
  strike: number;
  entryPremium: number;
  stopLoss: number;
  target1: number;
  target2: number;
  target3: number;
  riskReward: number;
  volume: number;
  expiry: string;
  fySymbol?: string;
}

export interface TradeAgentResult {
  symbol: Symbol;
  status: "READY" | "WAIT" | "BLOCKED" | "ERROR";
  action: TradeAction;
  confidence: number;
  bullishScore: number;
  bearishScore: number;
  spot: number;
  updatedAt: string;
  pcr: number;
  smartFlow: number;
  smartFlowAvailable: boolean;
  regime: string;
  signal3m: AgentTimeframeRead | null;
  signal5m: AgentTimeframeRead | null;
  tradePlan: AgentTradePlan | null;
  reasons: string[];
  blockers: string[];
  error?: string;
}

const STRIKE_STEP: Record<Symbol, number> = { NIFTY: 50, BANKNIFTY: 100, SENSEX: 100 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

function timeframeRead(
  timeframe: AgentTimeframe,
  candles: Candle[],
  now: number,
): AgentTimeframeRead | null {
  const intervalMs = timeframe === "3min" ? 3 * 60_000 : 5 * 60_000;
  const valid = candles
    .filter(c => Number.isFinite(c.close) && c.close > 0 && Number.isFinite(c.ts))
    .slice()
    .sort((a, b) => a.ts - b.ts)
    .filter(c => c.ts + intervalMs <= now + 5_000);

  if (valid.length < 25) return null;
  const closes = valid.map(c => c.close);
  const last = valid[valid.length - 1];
  const ema9 = calcEma(closes.slice(-40), 9);
  const ema21 = calcEma(closes.slice(-60), 21);
  const rsi = calcRsi(closes, 14);
  const vwap = computeVWAP(valid);
  const prior = valid[Math.max(0, valid.length - 5)];
  const momentumPct = prior.close > 0 ? ((last.close - prior.close) / prior.close) * 100 : 0;
  const priorVolumes = valid.slice(-21, -1).map(c => c.volume).filter(v => Number.isFinite(v) && v > 0);
  const averageVolume = priorVolumes.length ? priorVolumes.reduce((sum, value) => sum + value, 0) / priorVolumes.length : 0;
  const volumeRatio = averageVolume > 0 ? last.volume / averageVolume : 0;
  const vwapBias: AgentTimeframeRead["vwapBias"] = vwap == null
    ? "UNAVAILABLE"
    : last.close > vwap * 1.0003 ? "ABOVE"
    : last.close < vwap * 0.9997 ? "BELOW"
    : "AT";

  let score = 0;
  const reasons: string[] = [];
  if (last.close > ema9 && ema9 > ema21) {
    score += 30;
    reasons.push("Price > EMA 9 > EMA 21");
  } else if (last.close > ema21) {
    score += 12;
    reasons.push("Price is above EMA 21, but short EMA alignment is incomplete");
  } else if (last.close < ema9 && ema9 < ema21) {
    score -= 30;
    reasons.push("Price < EMA 9 < EMA 21");
  } else if (last.close < ema21) {
    score -= 12;
    reasons.push("Price is below EMA 21, but short EMA alignment is incomplete");
  } else {
    reasons.push("EMA trend is mixed");
  }

  if (vwapBias === "ABOVE") {
    score += 22;
    reasons.push("Price is above session VWAP");
  } else if (vwapBias === "BELOW") {
    score -= 22;
    reasons.push("Price is below session VWAP");
  } else {
    reasons.push(vwapBias === "UNAVAILABLE" ? "VWAP unavailable" : "Price is near VWAP");
  }

  const rsiContribution = clamp((rsi - 50) * 0.7, -18, 18);
  score += rsiContribution;
  reasons.push("RSI " + rsi.toFixed(1));

  const momentumContribution = clamp(momentumPct * 35, -18, 18);
  score += momentumContribution;
  reasons.push("Recent momentum " + (momentumPct >= 0 ? "+" : "") + momentumPct.toFixed(3) + "%");

  if (volumeRatio >= 1.2) {
    score += momentumPct > 0 ? 8 : momentumPct < 0 ? -8 : 0;
    reasons.push("Volume is " + volumeRatio.toFixed(2) + "x its recent average");
  } else {
    reasons.push("No strong volume expansion");
  }

  score = Number(clamp(score, -96, 96).toFixed(1));
  const signal: TradeAction = score >= 30
    ? "BUY CE"
    : score <= -30
      ? "BUY PE"
      : "WAIT";

  return {
    timeframe,
    signal,
    score,
    trend: score >= 18 ? "UP" : score <= -18 ? "DOWN" : "FLAT",
    close: last.close,
    ema9: Number(ema9.toFixed(2)),
    ema21: Number(ema21.toFixed(2)),
    rsi: Number(rsi.toFixed(1)),
    vwap: vwap == null ? null : Number(vwap.toFixed(2)),
    vwapBias,
    momentumPct: Number(momentumPct.toFixed(4)),
    volumeRatio: Number(volumeRatio.toFixed(2)),
    candleAt: new Date(last.ts).toISOString(),
    reasons,
  };
}

const actionDirection = (action: TradeAction) => action === "BUY CE" ? 1 : action === "BUY PE" ? -1 : 0;

// Process-local confirmation counter. The signal must agree on two
// consecutive Agent scans before the UI offers a paper-trade plan.
const confirmationState = new Map<Symbol, { action: TradeAction; count: number }>();

export function analyzeTradeAgent(
  snapshot: OptionChainSnapshot,
  market: {
    spot: number;
    prevClose: number;
    candles3m: Candle[];
    candles5m: Candle[];
    updatedAt: string;
  },
  now = Date.now(),
): TradeAgentResult {
  const symbol = snapshot.metrics.symbol;
  const reasons: string[] = [];
  const blockers: string[] = [];
  const signal3m = timeframeRead("3min", market.candles3m, now);
  const signal5m = timeframeRead("5min", market.candles5m, now);
  const snapshotSpot = snapshot.metrics.spot;
  const quoteCandleGapPct = signal3m && market.spot > 0
    ? Math.abs(market.spot - signal3m.close) / market.spot * 100
    : 100;
  const candleAgeMs = signal3m
    ? now - (new Date(signal3m.candleAt).getTime() + 3 * 60_000)
    : Number.POSITIVE_INFINITY;
  const candle5AgeMs = signal5m
    ? now - (new Date(signal5m.candleAt).getTime() + 5 * 60_000)
    : Number.POSITIVE_INFINITY;
  const snapshotAgeMs = now - new Date(snapshot.metrics.updatedAt).getTime();
  const quoteGapPct = market.spot > 0
    ? Math.abs(snapshotSpot - market.spot) / market.spot * 100
    : 100;

  if (!signal3m || !signal5m) blockers.push("Not enough completed FYERS 3-minute and 5-minute candles.");
  if (candleAgeMs > 10 * 60_000 || candleAgeMs < -60_000) blockers.push("Latest completed 3-minute candle is stale or has an invalid timestamp.");
  if (candle5AgeMs > 12 * 60_000 || candle5AgeMs < -60_000) blockers.push("Latest completed 5-minute candle is stale or has an invalid timestamp.");
  if (snapshotAgeMs > 120_000 || snapshotAgeMs < -30_000) blockers.push("Option-chain snapshot is stale.");
  if (quoteCandleGapPct > 0.75) blockers.push("Live quote and latest completed candle differ by more than 0.75%.");
  if (quoteGapPct > 0.35) blockers.push("FYERS quote and option-chain spot differ by more than 0.35%; signal blocked to prevent symbol/data mismatch.");
  if (!snapshot.metrics.smartFlowAvailable) blockers.push("Real OI-change baseline is still building; wait for another broker refresh.");
  if (snapshot.chain.length < 5) blockers.push("Option-chain data is incomplete.");
  if (snapshot.metrics.indiaVix >= 25) blockers.push("India VIX is extremely high; new option-buying setup blocked.");
  if (snapshot.metrics.regime === "RANGEBOUND") blockers.push("Market regime is rangebound; directional option buying is skipped.");
  if (isPastNewEntryCutoff()) blockers.push("New-entry cutoff has passed for the trading session.");

  const score3 = signal3m?.score ?? 0;
  const score5 = signal5m?.score ?? 0;
  let combined = score3 * 0.42 + score5 * 0.58;

  // Option-chain positioning is a confirmation factor, not a standalone
  // trading trigger. PCR and OI-change are deliberately capped.
  if (snapshot.metrics.pcr >= 1.05) {
    combined += 5;
    reasons.push("PCR " + snapshot.metrics.pcr.toFixed(2) + " leans supportive of calls");
  } else if (snapshot.metrics.pcr > 0 && snapshot.metrics.pcr <= 0.95) {
    combined -= 5;
    reasons.push("PCR " + snapshot.metrics.pcr.toFixed(2) + " leans supportive of puts");
  } else {
    reasons.push("PCR is neutral / inconclusive");
  }
  if (snapshot.metrics.smartFlowAvailable) {
    if (snapshot.metrics.smartFlow >= 15) {
      combined += 6;
      reasons.push("Real OI-change flow leans bullish");
    } else if (snapshot.metrics.smartFlow <= -15) {
      combined -= 6;
      reasons.push("Real OI-change flow leans bearish");
    } else {
      reasons.push("Real OI-change flow is balanced");
    }
  }

  combined = Number(clamp(combined, -100, 100).toFixed(1));
  const bullScore = Math.round(clamp(50 + combined / 2, 0, 100));
  const bearScore = Math.round(clamp(50 - combined / 2, 0, 100));
  const sameDirection = !!signal3m && !!signal5m &&
    signal3m.signal !== "WAIT" && signal3m.signal === signal5m.signal;
  const rawAction: TradeAction = sameDirection && combined >= 34
    ? "BUY CE"
    : sameDirection && combined <= -34
      ? "BUY PE"
      : "WAIT";

  if (!sameDirection) blockers.push("3-minute and 5-minute signals are not aligned.");
  if (Math.abs(combined) < 34) blockers.push("Directional score is below the confirmation threshold.");

  let confirmationCount = 0;
  if (rawAction === "WAIT") {
    confirmationState.set(symbol, { action: "WAIT", count: 0 });
  } else {
    const previous = confirmationState.get(symbol);
    confirmationCount = previous?.action === rawAction ? previous.count + 1 : 1;
    confirmationState.set(symbol, { action: rawAction, count: confirmationCount });
    if (confirmationCount < 2) blockers.push("Signal needs one more consecutive scan for confirmation.");
  }

  const confidence = Math.round(clamp(50 + Math.abs(combined) * 0.42, 50, 94));
  let action: TradeAction = rawAction;
  if (blockers.length > 0 || confidence < 66) action = "WAIT";
  if (confidence < 66 && rawAction !== "WAIT") blockers.push("Confidence is below 66/100.");

  let tradePlan: AgentTradePlan | null = null;
  if (action === "BUY CE" || action === "BUY PE") {
    const isCall = action === "BUY CE";
    const step = STRIKE_STEP[symbol];
    const preferredStrike = pickEntryStrike(snapshot.metrics.atmStrike, step, isCall);
    const selectedRow = snapshot.chain.find(row => row.strike === preferredStrike)
      ?? snapshot.chain.find(row => row.strike === snapshot.metrics.atmStrike);
    if (!selectedRow) {
      blockers.push("No ATM / one-step-ITM option row is available.");
      action = "WAIT";
    } else {
      const entryPremium = isCall ? selectedRow.ceLtp : selectedRow.peLtp;
      const volume = isCall ? selectedRow.ceVolume : selectedRow.peVolume;
      const iv = isCall ? selectedRow.ceIv : selectedRow.peIv;
      const optionFySymbol = isCall ? selectedRow.ceFySymbol : selectedRow.peFySymbol;
      if (!Number.isFinite(entryPremium) || entryPremium <= 0) {
        blockers.push("Live option premium is unavailable for the selected strike.");
        action = "WAIT";
      } else if (!Number.isFinite(volume) || (volume ?? 0) < 500) {
        blockers.push("Selected option has low / unavailable traded volume (<500); no paper entry plan.");
        action = "WAIT";
      } else if (!Number.isFinite(iv) || iv <= 0) {
        blockers.push("Selected option IV is unavailable; premium risk levels cannot be calculated.");
        action = "WAIT";
      } else {
        const expiryIso = getDefaultExpiry(symbol).iso;
        const daysToExpiry = daysUntil(expiryIso);
        const greeks = computeGreeks(market.spot, selectedRow.strike, iv, daysToExpiry);
        const levels = pickTradeLevels({
          spot: market.spot,
          entry: entryPremium,
          delta: greeks.delta,
          vix: snapshot.metrics.indiaVix,
          daysToExpiry,
          isCall,
          support: snapshot.metrics.support,
          resistance: snapshot.metrics.resistance,
        });
        tradePlan = {
          action,
          optionType: isCall ? "CE" : "PE",
          strike: selectedRow.strike,
          entryPremium,
          stopLoss: levels.stopLoss,
          target1: levels.target1,
          target2: levels.target2,
          target3: levels.target3,
          riskReward: levels.riskReward,
          volume: volume ?? 0,
          expiry: snapshot.recommendation.expiry,
          fySymbol: optionFySymbol,
        };
      }
    }
  }

  if (action === "WAIT" && blockers.length === 0) blockers.push("No trade until the 3m + 5m setup is aligned.");
  if (signal3m) reasons.unshift("3m: " + signal3m.signal + " (score " + signal3m.score + ")");
  if (signal5m) reasons.unshift("5m: " + signal5m.signal + " (score " + signal5m.score + ")");

  return {
    symbol,
    status: blockers.length > 0 ? "BLOCKED" : action === "WAIT" ? "WAIT" : "READY",
    action,
    confidence,
    bullishScore: bullScore,
    bearishScore: bearScore,
    spot: Number(market.spot.toFixed(2)),
    updatedAt: market.updatedAt,
    pcr: snapshot.metrics.pcr,
    smartFlow: snapshot.metrics.smartFlow,
    smartFlowAvailable: snapshot.metrics.smartFlowAvailable,
    regime: snapshot.metrics.regime,
    signal3m,
    signal5m,
    tradePlan: action === "BUY CE" || action === "BUY PE" ? tradePlan : null,
    reasons,
    blockers,
  };
}
