import { NextResponse } from "next/server";
import { fetchJson, getOrSetCache, parseNum } from "@/lib/cache";
import { fetchGoogleNewsRss } from "@/lib/rss";
import { UsMarketResponse, UsQuoteItem, UsSummaryLine } from "@/types/market";

interface WorldIndexRes {
  indexName?: string;
  closePrice?: string;
  compareToPreviousClosePrice?: string;
  fluctuationsRatio?: string;
  localTradedAt?: string;
}

interface WorldStockRes {
  stockName?: string;
  closePrice?: string;
  compareToPreviousClosePrice?: string;
  fluctuationsRatio?: string;
  localTradedAt?: string;
}

interface MarketIndexDetailRes {
  result?: {
    name?: string;
    closePrice?: string;
    calcPrice?: string;
    fluctuations?: string;
    fluctuationsRatio?: string;
    localTradedAt?: string;
  };
}

async function fetchWorldIndex(
  symbol: string,
  name: string,
  highlight = false
): Promise<UsQuoteItem> {
  try {
    const d = await fetchJson<WorldIndexRes>(
      `https://api.stock.naver.com/index/${encodeURIComponent(symbol)}/basic`
    );
    return {
      symbol,
      name,
      price: d.closePrice || "-",
      changeAmt: d.compareToPreviousClosePrice || "0",
      changeRate: parseNum(d.fluctuationsRatio),
      tradedAt: d.localTradedAt || "",
      highlight,
    };
  } catch {
    return { symbol, name, price: "-", changeAmt: "0", changeRate: 0, tradedAt: "", highlight };
  }
}

async function fetchUsStock(symbol: string, shortName: string): Promise<UsQuoteItem> {
  try {
    const d = await fetchJson<WorldStockRes>(
      `https://api.stock.naver.com/stock/${encodeURIComponent(symbol)}/basic`
    );
    return {
      symbol: symbol.split(".")[0],
      name: shortName,
      price: d.closePrice || "-",
      changeAmt: d.compareToPreviousClosePrice || "0",
      changeRate: parseNum(d.fluctuationsRatio),
      tradedAt: d.localTradedAt || "",
    };
  } catch {
    return { symbol: symbol.split(".")[0], name: shortName, price: "-", changeAmt: "0", changeRate: 0, tradedAt: "" };
  }
}

async function fetchMacro(
  category: string,
  reutersCode: string,
  name: string,
  suffix = ""
): Promise<UsQuoteItem> {
  try {
    const d = await fetchJson<MarketIndexDetailRes>(
      `https://m.stock.naver.com/front-api/marketIndex/productDetail?category=${category}&reutersCode=${encodeURIComponent(reutersCode)}`
    );
    const r = d.result;
    const rawPrice = r?.closePrice || r?.calcPrice || "-";
    return {
      symbol: reutersCode,
      name,
      price: rawPrice !== "-" ? `${rawPrice}${suffix}` : "-",
      changeAmt: r?.fluctuations || "0",
      changeRate: parseNum(r?.fluctuationsRatio),
      tradedAt: r?.localTradedAt || "",
    };
  } catch {
    return { symbol: reutersCode, name, price: "-", changeAmt: "0", changeRate: 0, tradedAt: "" };
  }
}

function buildUsSummary(
  indices: UsQuoteItem[],
  macro: UsQuoteItem[],
  bigTech: UsQuoteItem[]
): {
  sentimentLabel: string;
  sentimentTone: "up" | "down" | "neutral";
  summaryLines: UsSummaryLine[];
} {
  const spx = indices[0];
  const ndq = indices[1];
  const sox = indices[3];
  const us10y = macro[1];
  const vix = macro[2];

  const avgRate = ((spx?.changeRate || 0) + (ndq?.changeRate || 0)) / 2;
  const sentimentTone: "up" | "down" | "neutral" =
    avgRate >= 0.25 ? "up" : avgRate <= -0.25 ? "down" : "neutral";
  const sentimentLabel =
    sox && sox.changeRate >= 1.5
      ? "반도체 · 기술주 강세"
      : sox && sox.changeRate <= -1.5
      ? "반도체 · 기술주 약세"
      : sentimentTone === "up"
      ? "전반적 상승 마감"
      : sentimentTone === "down"
      ? "전반적 하락 마감"
      : "혼조세 마감";

  const sortedTech = [...bigTech].sort((a, b) => b.changeRate - a.changeRate);
  const topTech = sortedTech[0];
  const bottomTech = sortedTech[sortedTech.length - 1];

  const line1: UsSummaryLine = {
    label: "지수 · 빅테크 흐름",
    tone: sentimentTone,
    text: `S&P 500(${spx.changeRate > 0 ? "+" : ""}${spx.changeRate.toFixed(2)}%)·나스닥(${ndq.changeRate > 0 ? "+" : ""}${ndq.changeRate.toFixed(2)}%) 마감. 빅테크 중 ${topTech.symbol}(${topTech.changeRate > 0 ? "+" : ""}${topTech.changeRate.toFixed(2)}%)가 가장 강했고, ${bottomTech.symbol}(${bottomTech.changeRate > 0 ? "+" : ""}${bottomTech.changeRate.toFixed(2)}%)가 상대적으로 부진했습니다.`,
  };

  const soxTone: "up" | "down" | "neutral" =
    sox.changeRate >= 0.4 ? "up" : sox.changeRate <= -0.4 ? "down" : "neutral";
  const line2: UsSummaryLine = {
    label: "반도체 · 국내 연동",
    tone: soxTone,
    text:
      sox.changeRate >= 0.5
        ? `필라델피아 반도체 지수(SOX)가 ${sox.changeRate > 0 ? "+" : ""}${sox.changeRate.toFixed(2)}% 상승해 국내 반도체·장비주 투자심리에 우호적입니다.`
        : sox.changeRate <= -0.5
        ? `필라델피아 반도체 지수(SOX)가 ${sox.changeRate.toFixed(2)}% 하락해 국내 반도체 대형주 변동성에 유의할 필요가 있습니다.`
        : `필라델피아 반도체 지수(SOX)가 ${sox.changeRate > 0 ? "+" : ""}${sox.changeRate.toFixed(2)}% 보합권 마감으로 국내 개별 수급 장세가 예상됩니다.`,
    relatedStocks: [
      { code: "005930", name: "삼성전자" },
      { code: "000660", name: "SK하이닉스" },
      { code: "042700", name: "한미반도체" },
    ],
  };

  const bondTone: "up" | "down" | "neutral" =
    us10y.changeRate < 0 ? "up" : us10y.changeRate > 0 ? "down" : "neutral";
  const line3: UsSummaryLine = {
    label: "금리 · 변동성 지표",
    tone: bondTone,
    text: `미국 10년물 국채금리는 ${us10y.price}(${us10y.changeRate > 0 ? "+" : ""}${us10y.changeRate.toFixed(2)}%), VIX 공포지수는 ${vix.price}(${vix.changeRate > 0 ? "+" : ""}${vix.changeRate.toFixed(2)}%)를 기록했습니다.`,
  };

  return { sentimentLabel, sentimentTone, summaryLines: [line1, line2, line3] };
}

export async function GET() {
  try {
    const payload = await getOrSetCache<UsMarketResponse>("us:market:summary", 60000, async () => {
      const [spx, ndq, dji, sox, vix, usdkrw, us10y, wti, nvda, aapl, tsla, msft, amzn, meta, googl, headlines] =
        await Promise.all([
          fetchWorldIndex(".INX", "S&P 500"),
          fetchWorldIndex(".IXIC", "NASDAQ"),
          fetchWorldIndex(".DJI", "DOW JONES"),
          fetchWorldIndex(".SOX", "필라델피아 반도체", true),
          fetchWorldIndex(".VIX", "VIX"),
          fetchMacro("exchange", "FX_USDKRW", "원/달러", "원"),
          fetchMacro("bond", "US10YT=RR", "미 10년물", "%"),
          fetchMacro("energy", "CLcv1", "WTI 유가", "$"),
          fetchUsStock("NVDA.O", "엔비디아"),
          fetchUsStock("AAPL.O", "애플"),
          fetchUsStock("TSLA.O", "테슬라"),
          fetchUsStock("MSFT.O", "마이크로소프트"),
          fetchUsStock("AMZN.O", "아마존"),
          fetchUsStock("META.O", "메타"),
          fetchUsStock("GOOGL.O", "알파벳"),
          fetchGoogleNewsRss("미국증시 마감 나스닥 다우", 6).catch(() => []),
        ]);

      const indices = [spx, ndq, dji, sox];
      const macro = [usdkrw, us10y, vix, wti];
      const bigTech = [nvda, aapl, tsla, msft, amzn, meta, googl];
      const { sentimentLabel, sentimentTone, summaryLines } = buildUsSummary(
        indices,
        macro,
        bigTech
      );

      const tradedRaw = spx.tradedAt || ndq.tradedAt;
      const marketDate = tradedRaw ? tradedRaw.slice(0, 10).replace(/-/g, ".") : "최근 마감";

      return {
        updatedAt: new Date().toISOString(),
        marketDate,
        sentimentLabel,
        sentimentTone,
        indices,
        macro,
        bigTech,
        summaryLines,
        headlines,
      };
    });

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load US market";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
