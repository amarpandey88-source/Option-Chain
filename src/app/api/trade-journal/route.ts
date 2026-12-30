import { NextRequest, NextResponse } from "next/server";
import { withCalculatedFyersCharges } from "@/lib/fyers-options-charges";

function matchesResult(trade: ReturnType<typeof withCalculatedFyersCharges>, result: string | null) {
  if (result === "win") return trade.status !== "OPEN" && (trade.netPnl ?? 0) > 0;
  if (result === "loss") return trade.status !== "OPEN" && (trade.netPnl ?? 0) <= 0;
  return true;
}

// db/ensureSchema are imported dynamically INSIDE each try block below, not
// statically at the top of the file. If module resolution or client
// construction ever fails (missing/stale generated Prisma client, wrong
// binary, etc.), a static top-level import throws before any try/catch in
// this file even exists — Next.js then serves its own raw, non-JSON crash
// page. That's exactly what produces a blank "HTTP 500" with no real error
// message: the client-side fetch tries to res.json() a non-JSON body, that
// parse silently fails, and the toast falls back to a useless generic
// "HTTP 500". A dynamic import here happens *inside* the try block, so any
// failure — at any stage — is guaranteed to come back as a real JSON error
// with an actual message instead of a mystery crash.

export async function GET(req: NextRequest) {
  try {
    const { db, ensureSchema } = await import("@/lib/db");
    await ensureSchema();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const limit = parseInt(searchParams.get("limit") || "50", 10);
    const symbol = searchParams.get("symbol");
    // New filters — additive, kept separate from the existing `status`
    // param (OPEN/CLOSED) so page.tsx's and multi-symbol-watcher.ts's
    // existing `?status=OPEN` calls keep behaving exactly as before.
    const result = searchParams.get("result"); // "win" | "loss" | "open" | null (= all)
    const period = searchParams.get("period"); // "today" | "7d" | "30d" | "month" | null (= all time)
    const fromDate = searchParams.get("fromDate");
    const toDate = searchParams.get("toDate");
    const action = searchParams.get("action"); // "BUY CE" | "BUY PE" | null (= all)
    const source = searchParams.get("source"); // "live" | "background" | null (= all) — background trades are the ones the multi-symbol watcher auto-fired (see multi-symbol-watcher.ts's alertId prefix)

    const where: any = {};
    if (status === "OPEN") where.status = "OPEN";
    else if (status === "CLOSED") where.status = { in: ["TARGET1_HIT", "TARGET2_HIT", "TARGET3_HIT", "SL_HIT", "MANUAL_CLOSE", "EOD_SQUAREOFF"] };
    if (symbol && symbol !== "ALL") where.symbol = symbol;
    if (action === "BUY CE" || action === "BUY PE") where.action = action;
    if (source === "background") where.alertId = { startsWith: "bg-" };
    else if (source === "live") where.alertId = { not: { startsWith: "bg-" } };

    if (result === "open") {
      where.status = "OPEN";
    } else if (result === "win") {
      where.status = { not: "OPEN" };
    } else if (result === "loss") {
      where.status = { not: "OPEN" };
    }

    if (period === "custom") {
      const parseIstDate = (value: string, endOfDay: boolean): Date | null => {
        const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
        if (!match) return null;
        const [, year, month, day] = match;
        const check = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
        if (check.getUTCFullYear() !== Number(year) || check.getUTCMonth() !== Number(month) - 1 || check.getUTCDate() !== Number(day)) return null;
        return new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}+05:30`);
      };
      if (!fromDate || !toDate) return NextResponse.json({ error: "Both custom date boundaries are required" }, { status: 400 });
      const from = parseIstDate(fromDate, false);
      const to = parseIstDate(toDate, true);
      if (!from || !to || from > to) return NextResponse.json({ error: "Invalid custom date range" }, { status: 400 });
      where.openedAt = { gte: from, lte: to };
    } else if (period && period !== "all") {
      // "Today"/period boundaries reasoned in IST, matching how the rest
      // of the app already reasons about the trading day (EOD square-off,
      // multi-symbol-watcher's daily trade cap, etc.) rather than the
      // server's own local timezone.
      const nowIst = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
      let from: Date;
      if (period === "today") {
        from = new Date(nowIst); from.setHours(0, 0, 0, 0);
      } else if (period === "7d") {
        from = new Date(nowIst.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (period === "30d") {
        from = new Date(nowIst.getTime() - 30 * 24 * 60 * 60 * 1000);
      } else if (period === "month") {
        from = new Date(nowIst.getFullYear(), nowIst.getMonth(), 1);
      } else {
        from = new Date(0);
      }
      // openedAt is stored as a real UTC instant, so converting the IST
      // boundary back with the same offset keeps the comparison correct
      // regardless of the server's own local timezone.
      const istOffsetMs = nowIst.getTime() - Date.now();
      where.openedAt = { gte: new Date(from.getTime() - istOffsetMs) };
    }

    const trades = (await db.tradeJournal.findMany({ where, orderBy: { openedAt: "desc" }, take: Math.min(limit, 200) }))
      .map(withCalculatedFyersCharges)
      .filter(trade => matchesResult(trade, result));

    // Stats reflect the SAME filters as the trade list above (minus the
    // take/limit cap) — so the win-rate/P&L summary always matches what's
    // actually shown in the filtered table, not some separate unfiltered
    // view of everything.
    const allTrades = (await db.tradeJournal.findMany({ where, orderBy: { openedAt: "desc" }, take: 2000 }))
      .map(withCalculatedFyersCharges)
      .filter(trade => matchesResult(trade, result));
    const closed = allTrades.filter(t => t.status !== "OPEN" && t.totalPnl !== null);
    const wins = closed.filter(t => (t.netPnl ?? 0) > 0);
    const losses = closed.filter(t => (t.netPnl ?? 0) <= 0);
    const totalPnl = closed.reduce((s, t) => s + (t.netPnl ?? 0), 0);
    const winRate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;
    const avgWin = wins.length > 0 ? wins.reduce((s, t) => s + (t.netPnl ?? 0), 0) / wins.length : 0;
    const avgLoss = losses.length > 0 ? losses.reduce((s, t) => s + (t.netPnl ?? 0), 0) / losses.length : 0;
    // Attach the market context recorded when each trade opened (for the
    // journal's hover card). Best-effort: any failure just means no context.
    let tradesOut: any[] = trades;
    try {
      if (trades.length > 0) {
        const ids = trades.map(t => t.alertId);
        const ctxRows = await db.$queryRawUnsafe<{ alertId: string; context: string }[]>(
          `SELECT "alertId", "context" FROM "TradeContext" WHERE "alertId" IN (${ids.map(() => "?").join(",")})`, ...ids);
        const byId = new Map<string, string>(ctxRows.map(r => [r.alertId, r.context] as [string, string]));
        tradesOut = trades.map(t => {
          let entryContext: unknown = null;
          const raw = byId.get(t.alertId);
          if (raw) { try { entryContext = JSON.parse(raw); } catch { /* ignore malformed */ } }
          return { ...t, entryContext };
        });
      }
    } catch (e) { console.error("[trade-journal GET] entry context not attached:", e); }
    return NextResponse.json({ trades: tradesOut, stats: { total: allTrades.length, open: allTrades.filter(t => t.status === "OPEN").length, closed: closed.length, wins: wins.length, losses: losses.length, winRate: Number(winRate.toFixed(1)), totalPnl: Number(totalPnl.toFixed(2)), avgWin: Number(avgWin.toFixed(2)), avgLoss: Number(avgLoss.toFixed(2)) } });
  } catch (err: any) {
    console.error("[trade-journal GET] error:", err);
    return NextResponse.json({ error: err?.message || String(err) || "Failed to load trade journal" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { db, ensureSchema } = await import("@/lib/db");
    await ensureSchema();
    const body = await req.json();
    const req_ = ["alertId","symbol","action","optionType","strike","entryPremium","stopLoss","target1","target2","target3","entrySpot","confidence","sentiment","rationale"];
    for (const f of req_) if (body[f] === undefined || body[f] === null) return NextResponse.json({ error: `Missing field: ${f}` }, { status: 400 });
    const existing = await db.tradeJournal.findUnique({ where: { alertId: body.alertId } });
    if (existing) return NextResponse.json({ trade: existing, duplicate: true });
    let trade;
    try {
      trade = await db.tradeJournal.create({ data: { alertId: body.alertId, symbol: body.symbol, action: body.action, optionType: body.optionType, strike: parseInt(body.strike, 10), entryPremium: parseFloat(body.entryPremium), stopLoss: parseFloat(body.stopLoss), target1: parseFloat(body.target1), target2: parseFloat(body.target2), target3: parseFloat(body.target3), entrySpot: parseFloat(body.entrySpot), confidence: parseInt(body.confidence, 10), sentiment: body.sentiment, dataSource: body.dataSource || "unknown", expiryDate: body.expiryDate || null, regime: body.regime || null, smartFactors: body.smartFactors ? JSON.stringify(body.smartFactors) : null, rationale: body.rationale, status: "OPEN" } });
    } catch (createError: any) {
      // Two devices may submit the same signal at the same time. The unique
      // alertId index is the final concurrency guard: turn a race-lost insert
      // into the same idempotent response as the earlier pre-check above.
      if (createError?.code === "P2002") {
        const duplicate = await db.tradeJournal.findUnique({ where: { alertId: body.alertId } });
        if (duplicate) return NextResponse.json({ trade: duplicate, duplicate: true });
      }
      throw createError;
    }
    // Best-effort: remember the market context this trade opened in, for the
    // trade-reference learning. A failure here must never fail the journal save.
    if (body.entryContext && typeof body.entryContext === "object") {
      try {
        const { recordTradeContext } = await import("@/lib/trade-reference");
        await recordTradeContext(trade.alertId, body.entryContext);
      } catch (e) { console.error("[trade-journal POST] entryContext not recorded:", e); }
    }
    return NextResponse.json({ trade, created: true });
  } catch (err: any) { console.error("[trade-journal POST] error:", err); return NextResponse.json({ error: err?.message || String(err) || "Failed" }, { status: 500 }); }
}

export async function DELETE(req: NextRequest) {
  try {
    const { db, ensureSchema } = await import("@/lib/db");
    await ensureSchema();
    const { searchParams } = new URL(req.url);
    if (searchParams.get("confirm") !== "DELETE") return NextResponse.json({ error: "Confirmation required" }, { status: 400 });
    const result = await db.tradeJournal.deleteMany({});
    return NextResponse.json({ deleted: result.count });
  } catch (err: any) {
    console.error("[trade-journal DELETE] error:", err);
    return NextResponse.json({ error: err?.message || String(err) || "Failed to clear trade journal" }, { status: 500 });
  }
}
