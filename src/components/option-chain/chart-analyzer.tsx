"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Symbol } from "@/lib/types";

type Candle = {open:number;high:number;low:number;close:number;volume:number;ts:number;ema9:number;ema21:number};
type Result = {symbol:Symbol;timeframe:string;spot:number;updatedAt:string;candles:Candle[];indicators:{ema9:number;ema21:number;rsi:number;vwap:number;support:number;resistance:number;pattern:string};confirmation:{action:string;confidence:number;status:string;pcr:number;smartFlow:number;reasons:string[];blockers:string[]}};
const fmt=(n:number)=>n.toLocaleString("en-IN",{maximumFractionDigits:2});
export function ChartAnalyzer({symbol}:{symbol:Symbol}) {
  const [timeframe,setTimeframe]=useState<"3"|"5">("5");
  const {data,isLoading,error,refetch,isFetching}=useQuery<Result>({
    queryKey:["chart-analyzer",symbol,timeframe],
    queryFn:async()=>{const r=await fetch("/api/chart-analysis?symbol="+symbol+"&timeframe="+timeframe,{cache:"no-store"});const j=await r.json();if(!r.ok)throw new Error(j.message||"Chart data unavailable");return j;},
    refetchInterval:60000,staleTime:20000,retry:1
  });
  return <div className="space-y-4 text-slate-100">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-bold">AI Chart Analyzer · {symbol}</h2><p className="text-xs text-slate-500">FYERS verified candles · completed bars · signal guidance only</p></div>
      <div className="flex gap-2"><Button size="sm" variant={timeframe==="3"?"default":"outline"} onClick={()=>setTimeframe("3")}>3 MIN</Button><Button size="sm" variant={timeframe==="5"?"default":"outline"} onClick={()=>setTimeframe("5")}>5 MIN</Button><Button size="sm" variant="outline" onClick={()=>refetch()}>{isFetching?"Refreshing…":"Refresh"}</Button></div>
    </div>
    {isLoading?<Card className="border-[#263240] bg-[#0f1620] p-8 text-center text-sm text-slate-400">Loading FYERS chart candles…</Card>:error?<Card className="border-amber-800/40 bg-[#0f1620] p-5 text-sm text-amber-200">{error instanceof Error?error.message:"Chart data unavailable"}<p className="mt-2 text-xs text-slate-500">Connect FYERS and ensure the cloud backend has an active broker session.</p></Card>:data?<>
      <Card className="border-[#263240] bg-[#0f1620] p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><div className="text-xs text-slate-500">INDEX SPOT</div><div className="font-mono text-xl font-bold">{fmt(data.spot)}</div></div><Badge variant="outline" className="border-cyan-700/40 text-cyan-300">FYERS LIVE · {timeframe}M</Badge></div>
        <div className="h-[260px] w-full overflow-hidden rounded-md bg-[#090d13] p-2">
          <svg viewBox="0 0 900 250" preserveAspectRatio="none" className="h-full w-full">
            {(()=>{const cs=data.candles;const min=Math.min(...cs.map(c=>c.low));const max=Math.max(...cs.map(c=>c.high));const span=max-min||1;const y=(v:number)=>230-(v-min)/span*210;const step=880/cs.length;return <>{cs.map((c,i)=>{const x=10+i*step+step/2;const bull=c.close>=c.open;return <g key={c.ts}><line x1={x} x2={x} y1={y(c.high)} y2={y(c.low)} stroke={bull?"#34d399":"#fb7185"} strokeWidth="1.4"/><rect x={x-step*.28} y={Math.min(y(c.open),y(c.close))} width={Math.max(2,step*.56)} height={Math.max(1.5,Math.abs(y(c.open)-y(c.close)))} fill={bull?"#10b981":"#f43f5e"}/></g>})}<polyline fill="none" stroke="#fbbf24" strokeWidth="1.5" points={cs.map((c,i)=>(10+i*step+step/2)+","+y(c.ema9)).join(" ")}/><polyline fill="none" stroke="#60a5fa" strokeWidth="1.5" points={cs.map((c,i)=>(10+i*step+step/2)+","+y(c.ema21)).join(" ")}/></>;})()}
          </svg>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-400"><span className="text-emerald-400">■ Bull candle</span><span className="text-rose-400">■ Bear candle</span><span className="text-amber-400">━ EMA 9</span><span className="text-blue-400">━ EMA 21</span></div>
      </Card>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([["EMA 9",data.indicators.ema9],["EMA 21",data.indicators.ema21],["RSI 14",data.indicators.rsi],["VWAP",data.indicators.vwap],["Support",data.indicators.support],["Resistance",data.indicators.resistance]] as [string,number][]).map(([label,value])=><Card key={label} className="border-[#263240] bg-[#0f1620] p-3"><div className="text-[10px] text-slate-500">{label}</div><div className="mt-1 font-mono text-sm font-semibold">{fmt(value)}</div></Card>)}
        <Card className="col-span-2 border-[#263240] bg-[#0f1620] p-3"><div className="text-[10px] text-slate-500">CANDLE PATTERN</div><div className="mt-1 text-sm font-semibold">{data.indicators.pattern}</div></Card>
      </div>
      <Card className="border-[#263240] bg-[#0f1620] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="text-xs text-slate-500">CHART + OPTION CHAIN CONFIRMATION</div><div className="mt-1 text-xl font-bold">{data.confirmation.action}</div></div><Badge variant="outline" className="border-cyan-700/40 text-cyan-300">{data.confirmation.confidence}% confidence</Badge></div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs"><div className="rounded bg-[#090d13] p-2">PCR <b className="ml-1">{data.confirmation.pcr.toFixed(2)}</b></div><div className="rounded bg-[#090d13] p-2">Smart Flow <b className="ml-1">{data.confirmation.smartFlow}</b></div></div>
        {data.confirmation.reasons.slice(0,4).map((x,i)=><p key={i} className="mt-2 text-xs text-slate-400">• {x}</p>)}
        {data.confirmation.blockers.slice(0,4).map((x,i)=><p key={i} className="mt-2 text-xs text-amber-300">• {x}</p>)}
        <p className="mt-3 border-t border-[#263240] pt-2 text-[10px] text-slate-500">No live orders are placed. Signals are guidance only; paper-trade controls remain in the AI Trade Agent.</p>
      </Card>
    </>:null}
  </div>;
}
