import { NextRequest, NextResponse } from "next/server";
import { fetchJson, getOrSetCache } from "@/lib/cache";
import { EXCLUDED_STOCK_NAME_PATTERN, fetchBatchDomesticQuotes } from "@/lib/domestic";
import { MarketType, SearchStockItem } from "@/types/market";

interface NaverAutoCompleteRes {
  result?: {
    items?: Array<{
      code?: string;
      name?: string;
      typeCode?: string;
      nationCode?: string;
      isEtf?: boolean;
      stockEndType?: string;
    }>;
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || "").trim();

  if (!query) {
    return NextResponse.json({ query: "", items: [] });
  }

  try {
    const items = await getOrSetCache<SearchStockItem[]>(
      `domestic:search:${query.toLowerCase()}`,
      5000,
      async () => {
        const res = await fetchJson<NaverAutoCompleteRes>(
          `https://m.stock.naver.com/front-api/search/autoComplete?query=${encodeURIComponent(query)}&target=stock`
        );

        const rawItems = res.result?.items || [];
        const matched = rawItems
          .filter((item) => {
            if (item.nationCode !== "KOR") return false;
            if (item.isEtf) return false;
            if (item.stockEndType && item.stockEndType !== "stock") return false;
            const t = (item.typeCode || "").toUpperCase();
            if (t !== "KOSPI" && t !== "KOSDAQ") return false;
            if (!item.code || !item.name) return false;
            if (EXCLUDED_STOCK_NAME_PATTERN.test(item.name)) return false;
            return true;
          })
          .slice(0, 12);

        if (matched.length === 0) return [];

        const quotes = await fetchBatchDomesticQuotes(matched.map((m) => m.code!));
        const quoteMap = new Map(quotes.map((q) => [q.code, q]));

        return matched.map((m) => {
          const code = m.code!;
          const quote = quoteMap.get(code);
          const market: MarketType =
            (m.typeCode || "").toUpperCase() === "KOSDAQ" ? "KOSDAQ" : "KOSPI";
          return {
            code,
            name: quote?.name || m.name!,
            market: quote?.market || market,
            price: quote?.price ?? 0,
            changeAmt: quote?.changeAmt ?? 0,
            changeRate: quote?.changeRate ?? 0,
            tradingValueText: quote?.tradingValueText || "-",
            marketCapText: quote?.marketCapText || "-",
          };
        });
      }
    );

    return NextResponse.json(
      { query, items },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to search stocks";
    return NextResponse.json({ error: message, items: [] }, { status: 502 });
  }
}
