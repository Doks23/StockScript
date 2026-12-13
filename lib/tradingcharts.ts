/**
 * Exchange ticker -> TradingCharts terminal URL.
 *
 * TradingCharts names an instrument by exchange id as well as ticker -
 * "NSEE11809:IIFL", "BSEE500325:RELIANCE" - and opens NIFTY instead when the id
 * is missing. The id is Dhan's security id (the NSE token or BSE scrip code),
 * so it comes from Dhan's security list.
 */

import type { ScripMaster, ScripRow } from "@/lib/brokers/dhan-scrip-master";

/** Share series first, so a company's listed debt never wins over its equity. */
const SHARE_SERIES = ["EQ", "BE", "BZ", "SM", "ST"];

/** "M&M", "M_M" and "M-M" are the same ticker written three ways. */
const loose = (ticker: string) => ticker.replace(/[&\-]/g, "_");

function seriesRank(row: ScripRow) {
  const rank = SHARE_SERIES.indexOf(row.series);
  return rank < 0 ? SHARE_SERIES.length : rank;
}

/** `symbol` is the "NSE:IIFL" form. Null when the security list has no match. */
export function tradingChartsUrl(master: ScripMaster, symbol: string): string | null {
  const [prefix, rest] = symbol.trim().toUpperCase().split(":");
  const ticker = rest ?? prefix;
  const preferred = rest && prefix === "BSE" ? "BSE" : "NSE";
  if (!ticker) return null;

  const matches = master.rows.filter((row) => loose(row.ticker) === loose(ticker));
  const best = matches.sort(
    (a, b) =>
      Number(a.exchange !== preferred) - Number(b.exchange !== preferred) ||
      Number(a.ticker !== ticker) - Number(b.ticker !== ticker) ||
      seriesRank(a) - seriesRank(b),
  )[0];
  if (!best) return null;

  const id = `${best.exchange}E${best.securityId}:${best.ticker}`;
  return `https://tradingcharts.co/terminal?symbol=${encodeURIComponent(id)}`;
}
