"use client";

/**
 * Stop-loss slippage: how far past the stop the exit actually filled.
 *
 * Deliberately small - four numbers and one bar per stopped-out trade. The
 * question it answers is "is slippage a rounding error or a leak", so the
 * numbers lead and the chart is only there to show whether it is a steady
 * drip or a few bad gaps.
 */

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { StopSlip } from "@/lib/stop-slippage";

const LOSS = "#b33f40";
const OK = "#157f5b";
const MUTED = "#6b7280";
const GRID = "#e4e7e4";

const fmtPct = (value: number) => `${value.toFixed(2)}%`;
const fmtMoney = (value: number) =>
  `${value < 0 ? "-" : ""}₹${Math.abs(Math.round(value)).toLocaleString("en-IN")}`;

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function Tile({ label, value, hint, bad }: { label: string; value: string; hint?: string; bad?: boolean }) {
  return (
    <div className="rounded-xl border border-line bg-panel px-3 py-2.5">
      <p className="text-[10px] font-medium uppercase tracking-wider text-muted">{label}</p>
      <p className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${bad ? "text-loss" : "text-ink"}`}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[11px] leading-tight text-muted">{hint}</p>}
    </div>
  );
}

export function StopSlippagePanel({ slips, rangeLabel }: { slips: StopSlip[]; rangeLabel: string }) {
  const stats = useMemo(() => {
    if (!slips.length) return null;
    const pcts = slips.map((s) => s.slipPct);
    const worse = slips.filter((s) => s.slipPct > 0);
    return {
      avgPct: pcts.reduce((a, b) => a + b, 0) / slips.length,
      medianPct: median(pcts),
      avgR: slips.reduce((a, s) => a + s.slipR, 0) / slips.length,
      worstPct: Math.max(...pcts),
      totalAmount: slips.reduce((a, s) => a + s.slipAmount, 0),
      worseCount: worse.length,
    };
  }, [slips]);

  return (
    <section className="space-y-3 rounded-2xl border border-line bg-panel p-4">
      <div>
        <h2 className="font-display text-base font-semibold text-ink">Stop-loss slippage</h2>
        <p className="mt-0.5 text-xs text-muted">
          Exit fill vs your stop price, for trades tagged exit trigger &ldquo;SL&rdquo; ({rangeLabel}).
          Positive = filled worse than the stop. Trailing SL exits, and stops that were trailed into profit, are left out - their stop moved.
        </p>
      </div>

      {!stats ? (
        <p className="text-sm text-muted">
          No stopped-out trades to measure. A trade needs exit trigger &ldquo;SL&rdquo; and a stop
          price (use Fetch SL on the journal) to show up here.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Tile label="Stopped trades" value={String(slips.length)} hint={`${stats.worseCount} filled worse than stop`} />
            <Tile label="Avg slippage" value={fmtPct(stats.avgPct)} hint="of the stop price" bad={stats.avgPct > 0} />
            <Tile label="Median" value={fmtPct(stats.medianPct)} hint="typical stop-out" bad={stats.medianPct > 0} />
            <Tile label="Avg in R" value={`${stats.avgR.toFixed(2)}R`} hint="extra loss beyond -1R" bad={stats.avgR > 0} />
            <Tile label="Worst" value={fmtPct(stats.worstPct)} bad={stats.worstPct > 0} />
            <Tile label="Total cost" value={fmtMoney(stats.totalAmount)} hint="lost to slippage" bad={stats.totalAmount > 0} />
          </div>

          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={slips} margin={{ top: 8, right: 8, left: -12, bottom: 4 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="symbol" tick={{ fontSize: 9, fill: MUTED }} axisLine={{ stroke: GRID }} tickLine={false} interval={0} angle={-45} textAnchor="end" height={54} />
                <YAxis tick={{ fontSize: 10, fill: MUTED }} axisLine={false} tickLine={false} width={44} tickFormatter={(v) => `${v}%`} />
                <ReferenceLine y={0} stroke={MUTED} />
                <Tooltip
                  cursor={{ fill: "rgba(15,23,32,0.04)" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const s = payload[0].payload as StopSlip;
                    return (
                      <div className="rounded-lg border border-line bg-white/95 px-3 py-2 text-xs shadow-soft">
                        <p className="font-semibold text-ink">{s.symbol}</p>
                        <p className="text-muted">Stop {s.stop} &rarr; filled {s.fill}</p>
                        <p className="text-muted">
                          {fmtPct(s.slipPct)} &middot; {s.slipR.toFixed(2)}R &middot; {fmtMoney(s.slipAmount)}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="slipPct" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                  {slips.map((s) => (
                    <Cell key={s.id} fill={s.slipPct > 0 ? LOSS : OK} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
}
