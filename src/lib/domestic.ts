import { fetchJson, parseNum } from "@/lib/cache";
import { DomesticStockItem, MarketType } from "@/types/market";

interface NaverPollingRes {
  datas?: Array<{
    itemCode?: string;
    stockName?: string;
    stockExchangeType?: { name?: string; nameKor?: string };
    closePrice?: string;
    closePriceRaw?: string;
    compareToPreviousClosePrice?: string;
    compareToPreviousClosePriceRaw?: string;
    fluctuationsRatio?: string;
    fluctuationsRatioRaw?: string;
    accumulatedTradingVolume?: string;
    accumulatedTradingVolumeRaw?: string;
    accumulatedTradingValue?: string;
    accumulatedTradingValueRaw?: string;
    marketValueFullRaw?: string;
    marketStatus?: string;
    localTradedAt?: string;
  }>;
}

export const EXCLUDED_STOCK_NAME_PATTERN =
  /(\bETF\b|\bETN\b|선물|인버스|레버리지|스팩|\bSPAC\b|2X|3X|^KODEX\s|^TIGER\s|^ACE\s|^RISE\s|^KBSTAR\s|^SOL\s|^PLUS\s|^HANARO\s|^KOSEF\s|^ARIRANG\s|^TIMEFOLIO\s|^KIWOOM\s|^KINDEX\s|^WOORI\s|^TREX\s)/i;

export function formatCompactWon(rawWon: number, fallback = "-"): string {
  if (!rawWon || rawWon <= 0) return fallback || "-";
  const eok = rawWon / 100_000_000;
  if (eok >= 10000) return `${(eok / 10000).toFixed(2)}조`;
  if (eok >= 1) return `${Math.round(eok).toLocaleString("ko-KR")}억`;
  return `${Math.round(rawWon / 10000).toLocaleString("ko-KR")}만`;
}

export async function fetchBatchDomesticQuotes(
  codes: string[]
): Promise<DomesticStockItem[]> {
  const uniqueCodes = Array.from(
    new Set(codes.map((c) => c.trim()).filter((c) => /^[0-9A-Za-z]{4,10}$/.test(c)))
  ).slice(0, 50);

  if (uniqueCodes.length === 0) return [];

  // Split into chunks of 25 codes to stay well within URL length limits
  const chunks: string[][] = [];
  for (let i = 0; i < uniqueCodes.length; i += 25) {
    chunks.push(uniqueCodes.slice(i, i + 25));
  }

  const responses = await Promise.all(
    chunks.map((chunk) =>
      fetchJson<NaverPollingRes>(
        `https://polling.finance.naver.com/api/realtime/domestic/stock/${chunk.join(",")}`
      ).catch(() => ({ datas: [] }))
    )
  );

  const byCode = new Map<string, DomesticStockItem>();
  for (const res of responses) {
    for (const d of res.datas || []) {
      const code = d.itemCode || "";
      if (!code) continue;
      const exName = (d.stockExchangeType?.name || "KOSPI").toUpperCase();
      const market: MarketType = exName === "KOSDAQ" ? "KOSDAQ" : "KOSPI";
      const tradingValRaw = parseNum(d.accumulatedTradingValueRaw);
      const marketCapRaw = parseNum(d.marketValueFullRaw);

      byCode.set(code, {
        rank: 0,
        code,
        name: d.stockName || code,
        market,
        price: parseNum(d.closePriceRaw || d.closePrice),
        changeAmt: parseNum(d.compareToPreviousClosePriceRaw || d.compareToPreviousClosePrice),
        changeRate: parseNum(d.fluctuationsRatioRaw || d.fluctuationsRatio),
        volume: parseNum(d.accumulatedTradingVolumeRaw || d.accumulatedTradingVolume),
        tradingValueRaw: tradingValRaw,
        tradingValueText: formatCompactWon(tradingValRaw, d.accumulatedTradingValue || "-"),
        marketCapRaw,
        marketCapText: formatCompactWon(marketCapRaw, "-"),
        marketStatus: d.marketStatus || "CLOSE",
        tradedAt: d.localTradedAt || new Date().toISOString(),
        miniChartUrl: `https://financial-vn.pstatic.net/chart/mobile/mini/krx/${code}_interest.png`,
        logoUrl: `https://ssl.pstatic.net/imgstock/fn/real/logo/png/stock/Stock${code}.png`,
        naverUrl: `https://stock.naver.com/domestic/stock/${code}`,
      });
    }
  }

  // Preserve original requested order
  const ordered: DomesticStockItem[] = [];
  uniqueCodes.forEach((code) => {
    const item = byCode.get(code);
    if (item) {
      ordered.push({ ...item, rank: ordered.length + 1 });
    }
  });

  return ordered;
}
