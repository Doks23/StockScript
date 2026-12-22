import type { GroupedTradeRow } from "@/lib/trade-utils";

/**
 * One stopped-out trade: where the stop was set against where the exit filled.
 *
 * Slippage is signed so that positive is always bad - the fill was worse than
 * the stop, whichever direction the trade was in. A long stopped at 100 that
 * sells at 98.5 slipped +1.5 (1.5%); one that sells at 100.2 slipped -0.2.
 */
export type StopSlip = {
  id: string;
  symbol: string;
  /** Entry day, for ordering and the tooltip. */
  date: string;
  stop: number;
  fill: number;
  /** Worse-than-stop distance as a % of the stop price. */
  slipPct: number;
  /** The same distance in multiples of the trade's own risk per share. */
  slipR: number;
  /** Rupees lost to the slippage on the quantity the stop actually sold. */
  slipAmount: number;
};

/** True when the journal tags this exit as the original stop being hit. */
function hitInitialStop(exitTrigger: string | null) {
  if (!exitTrigger) return false;
  // "Trailing SL" is deliberately not matched: the stop on file is the first
  // one placed, and a trailed stop sits somewhere else, so measuring the fill
  // against it would report the trail as slippage.
  return exitTrigger.split(",").some((part) => part.trim().toUpperCase() === "SL");
}

export function buildStopSlippage(rows: GroupedTradeRow[]): StopSlip[] {
  const slips: StopSlip[] = [];

  for (const row of rows) {
    if (row.derivedStatus !== "CLOSED") continue;
    if (!hitInitialStop(row.exitTrigger)) continue;
    if (!row.stopLoss || row.stopLoss <= 0) continue;

    // The last exit is the one the stop produced; earlier exits on the same
    // trade were partial sells at prices of the trader's own choosing.
    const stopLeg = row.exitLegs[row.exitLegs.length - 1];
    const entry = row.entryLegs[0]?.price ?? row.weightedEntryPrice;
    if (!stopLeg || !(stopLeg.price > 0) || !(entry > 0)) continue;

    const direction = row.tradeType === "SHORT" ? -1 : 1;
    // The initial stop sits on the loss side of entry. A fill past entry on the
    // profit side means the stop was trailed up before it was hit, so the
    // stop on file is stale and the gap to it is the trail, not slippage.
    if (direction * (stopLeg.price - entry) > 0) continue;
    // Per share, worse-than-stop positive.
    const perShare = direction * (row.stopLoss - stopLeg.price);
    const riskPerShare = Math.abs(entry - row.stopLoss);
    if (riskPerShare <= 0) continue;

    slips.push({
      id: row.id,
      symbol: row.symbol,
      date: row.entryLegs[0]?.dateTime.toISOString() ?? "",
      stop: row.stopLoss,
      fill: stopLeg.price,
      slipPct: (perShare / row.stopLoss) * 100,
      slipR: perShare / riskPerShare,
      slipAmount: perShare * stopLeg.qty,
    });
  }

  return slips.sort((a, b) => a.date.localeCompare(b.date));
}
