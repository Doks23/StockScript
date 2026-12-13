/**
 * GET /api/chart?symbol=NSE:IIFL
 *
 * Redirects to that instrument's TradingCharts terminal. A route rather than a
 * plain link because the URL needs the exchange id, which lives in Dhan's
 * security list - too big to send to the browser, so it is looked up on click.
 */

import { NextResponse } from "next/server";
import { requireActiveUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-error";
import { getScripMaster } from "@/lib/brokers/dhan-scrip-master";
import { tradingChartsUrl } from "@/lib/tradingcharts";

/** A cold instance downloads the security list before it can answer. */
export const maxDuration = 120;

export async function GET(request: Request) {
  // Outside the try: this one is a page the browser navigates to, so a signed
  // out visitor should land on the login page, not on the redirect as JSON.
  await requireActiveUser();

  try {
    const symbol = new URL(request.url).searchParams.get("symbol")?.trim().slice(0, 60);
    if (!symbol) {
      return NextResponse.json({ error: "No symbol given." }, { status: 400 });
    }

    const master = await getScripMaster().catch(() => null);
    const target = master ? tradingChartsUrl(master, symbol) : null;

    if (!target) {
      // Without an id TradingCharts shows NIFTY, which looks like the right
      // chart at a glance. TradingView takes a bare ticker, so send it there.
      return NextResponse.redirect(
        `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(symbol)}`,
      );
    }

    const response = NextResponse.redirect(target);
    // Ids do not change day to day; a repeat click skips the server.
    response.headers.set("Cache-Control", "private, max-age=86400");
    return response;
  } catch (error) {
    return handleApiError(error, "Could not open the chart.");
  }
}
