import { NextRequest, NextResponse } from "next/server";
import { getOrSetCache } from "@/lib/cache";
import { fetchBatchDomesticQuotes } from "@/lib/domestic";
import { DomesticStockItem } from "@/types/market";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const codesParam = (searchParams.get("codes") || "").trim();
  const codes = codesParam
    .split(",")
    .map((c) => c.trim())
    .filter((c) => /^[0-9A-Za-z]{4,10}$/.test(c))
    .slice(0, 50);

  if (codes.length === 0) {
    return NextResponse.json({ updatedAt: new Date().toISOString(), stocks: [] });
  }

  try {
    const cacheKey = `domestic:quotes:${codes.join(",")}`;
    const stocks = await getOrSetCache<DomesticStockItem[]>(cacheKey, 3000, () =>
      fetchBatchDomesticQuotes(codes)
    );

    return NextResponse.json(
      {
        updatedAt: new Date().toISOString(),
        stocks,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch quotes";
    return NextResponse.json({ error: message, stocks: [] }, { status: 502 });
  }
}
