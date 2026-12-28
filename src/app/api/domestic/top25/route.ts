import { NextRequest, NextResponse } from "next/server";
import { fetchJson, getOrSetCache, parseNum } from "@/lib/cache";
import {
  DomesticStockItem,
  MarketIndexSummary,
  MarketType,
  SortType,
  Top25Response,
} from "@/types/market";

const ALLOWED_MARKETS: MarketType[] = ["KOSPI", "KOSDAQ"];
const ALLOWED_SORTS: SortType[] = ["priceTop", "marketValue", "up", "down", "quantTop"];

interface NaverStockListRes {
  stocks?: Array<{
    stockEndType?: string;
    itemCode?: string;
    stockName?: string;
    closePrice?: string;
    closePriceRaw?: string;
    compareToPreviousClosePrice?: string;
    compareToPreviousClosePriceRaw?: string;
    fluctuationsRatio?: string;
    accumulatedTradingVolumeRaw?: string;
    accumulatedTradingVolume?: string;
    accumulatedTradingValueRaw?: string;
    accumulatedTradingValueKrwHangeul?: string;
    marketValueRaw?: string;
    marketValueHangeul?: string;
    marketStatus?: string;
    localTradedAt?: string;
    stockMiniImageChart?: string;
    itemLogoPngUrl?: string;
    newPcUrl?: string;
  }>;
}

interface NaverIndexBasicRes {
  itemCode?: string;
  stockName?: string;
  closePrice?: string;
  compareToPreviousClosePrice?: string;
  fluctuationsRatio?: string;
  marketStatus?: string;
  localTradedAt?: string;
}

interface NaverFxRes {
  result?: {
    name?: string;
    closePrice?: string;
    calcPrice?: string;
    fluctuations?: string;
    fluctuationsRatio?: string;
    marketStatus?: string;
    localTradedAt?: string;
  };
}

function formatCompactHangeul(rawWon: number, fallback: string): string {
  if (!rawWon || rawWon <= 0) return fallback || "-";
  const eok = rawWon / 100_000_000;
  if (eok >= 10000) {
    return `${(eok / 10000).toFixed(2)}조`;
  }
  if (eok >= 1) {
    return `${Math.round(eok).toLocaleString("ko-KR")}억`;
  }
  return `${Math.round(rawWon / 10000).toLocaleString("ko-KR")}만`;
}

async function fetchIndexSummary(code: "KOSPI" | "KOSDAQ"): Promise<MarketIndexSummary> {
  const data = await fetchJson<NaverIndexBasicRes>(
    `https://m.stock.naver.com/api/index/${code}/basic`
  );
  return {
    code,
    name: code === "KOSPI" ? "코스피" : "코스닥",
    price: data.closePrice || "-",
    changeAmt: data.compareToPreviousClosePrice || "0",
    changeRate: parseNum(data.fluctuationsRatio),
    status: data.marketStatus || "CLOSE",
    tradedAt: data.localTradedAt || new Date().toISOString(),
  };
}

async function fetchUsdKrw(): Promise<MarketIndexSummary> {
  try {
    const data = await fetchJson<NaverFxRes>(
      "https://m.stock.naver.com/front-api/marketIndex/productDetail?category=exchange&reutersCode=FX_USDKRW"
    );
    const r = data.result;
    return {
      code: "USDKRW",
      name: "원/달러",
      price: r?.closePrice || r?.calcPrice || "-",
      changeAmt: r?.fluctuations || "0",
      changeRate: parseNum(r?.fluctuationsRatio),
      status: r?.marketStatus || "OPEN",
      tradedAt: r?.localTradedAt || new Date().toISOString(),
    };
  } catch {
    return {
      code: "USDKRW",
      name: "원/달러",
      price: "-",
      changeAmt: "0",
      changeRate: 0,
      status: "CLOSE",
      tradedAt: new Date().toISOString(),
    };
  }
}

type NaverRawStock = NonNullable<NaverStockListRes["stocks"]>[number];

const EXCLUDED_NAME_PATTERN = /(\bETF\b|\bETN\b|선물|인버스|레버리지|스팩|\bSPAC\b|2X|3X)/i;

function isPureEquityStock(item: NaverRawStock): boolean {
  if (item.stockEndType !== "stock") return false;
  const name = item.stockName || "";
  if (!name || EXCLUDED_NAME_PATTERN.test(name)) return false;
  return true;
}

async function fetchPureTop25Stocks(
  market: MarketType,
  sort: SortType
): Promise<NaverRawStock[]> {
  const collected: NaverRawStock[] = [];
  const seenCodes = new Set<string>();
  const maxPages = 4;

  for (let page = 1; page <= maxPages && collected.length < 25; page++) {
    const res = await fetchJson<NaverStockListRes>(
      `https://m.stock.naver.com/api/stocks/${sort}/${market}?page=${page}&pageSize=100`
    );
    const items = res.stocks || [];
    if (items.length === 0) break;

    for (const item of items) {
      const code = item.itemCode || "";
      if (!code || seenCodes.has(code)) continue;
      if (!isPureEquityStock(item)) continue;
      seenCodes.add(code);
      collected.push(item);
      if (collected.length >= 25) break;
    }
  }

  return collected;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const marketParam = (searchParams.get("market") || "KOSPI").toUpperCase() as MarketType;
  const sortParam = (searchParams.get("sort") || "priceTop") as SortType;

  const market: MarketType = ALLOWED_MARKETS.includes(marketParam) ? marketParam : "KOSPI";
  const sort: SortType = ALLOWED_SORTS.includes(sortParam) ? sortParam : "priceTop";

  try {
    const payload = await getOrSetCache<Top25Response>(
      `domestic:top25:${market}:${sort}`,
      3000,
      async () => {
        const [picked, kospi, kosdaq, usdkrw] = await Promise.all([
          fetchPureTop25Stocks(market, sort),
          getOrSetCache("index:KOSPI", 3000, () => fetchIndexSummary("KOSPI")),
          getOrSetCache("index:KOSDAQ", 3000, () => fetchIndexSummary("KOSDAQ")),
          getOrSetCache("index:USDKRW", 10000, () => fetchUsdKrw()),
        ]);

        const stocks: DomesticStockItem[] = picked.map((item, idx) => {
          const tradingValRaw = parseNum(item.accumulatedTradingValueRaw);
          const marketCapRaw = parseNum(item.marketValueRaw);
          const code = item.itemCode || "";
          return {
            rank: idx + 1,
            code,
            name: item.stockName || "-",
            market,
            price: parseNum(item.closePriceRaw || item.closePrice),
            changeAmt: parseNum(
              item.compareToPreviousClosePriceRaw || item.compareToPreviousClosePrice
            ),
            changeRate: parseNum(item.fluctuationsRatio),
            volume: parseNum(item.accumulatedTradingVolumeRaw || item.accumulatedTradingVolume),
            tradingValueRaw: tradingValRaw,
            tradingValueText: formatCompactHangeul(
              tradingValRaw,
              item.accumulatedTradingValueKrwHangeul || "-"
            ),
            marketCapRaw,
            marketCapText: formatCompactHangeul(marketCapRaw, item.marketValueHangeul || "-"),
            marketStatus: item.marketStatus || kospi.status,
            tradedAt: item.localTradedAt || kospi.tradedAt,
            miniChartUrl: item.stockMiniImageChart || "",
            logoUrl: item.itemLogoPngUrl || "",
            naverUrl: item.newPcUrl || `https://stock.naver.com/domestic/stock/${code}`,
          };
        });

        const marketStatus = stocks[0]?.marketStatus || kospi.status || "CLOSE";

        return {
          market,
          sort,
          updatedAt: new Date().toISOString(),
          marketStatus,
          indices: { kospi, kosdaq, usdkrw },
          stocks,
        };
      }
    );

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load domestic top 25";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
