import { NextRequest, NextResponse } from "next/server";
import { fetchJson, getOrSetCache, parseNum } from "@/lib/cache";
import { decodeHtmlEntities, formatNaverDatetime } from "@/lib/rss";
import {
  ChartPoint,
  ChartRange,
  InvestorTrendItem,
  StockDetailResponse,
  StockNewsItem,
  StockResearchItem,
} from "@/types/market";

interface NaverBasicRes {
  itemCode?: string;
  stockName?: string;
  closePrice?: string;
  compareToPreviousClosePrice?: string;
  fluctuationsRatio?: string;
  marketStatus?: string;
  localTradedAt?: string;
  stockExchangeType?: { nameKor?: string; name?: string };
  newPcUrl?: string;
}

interface NaverIntegrationRes {
  stockName?: string;
  totalInfos?: Array<{ code?: string; key?: string; value?: string }>;
  dealTrendInfos?: Array<{
    bizdate?: string;
    foreignerPureBuyQuant?: string;
    organPureBuyQuant?: string;
    individualPureBuyQuant?: string;
    foreignerHoldRatio?: string;
  }>;
  researches?: Array<{
    tit?: string;
    bnm?: string;
    wdt?: string;
    cd?: string;
    id?: string | number;
    targetPrice?: string;
  }>;
  consensusInfo?: {
    priceTargetMean?: string;
    recommMean?: string;
  };
}

interface NaverNewsGroup {
  items?: Array<{
    id?: string;
    officeId?: string;
    articleId?: string;
    officeName?: string;
    datetime?: string;
    titleFull?: string;
    title?: string;
    body?: string;
    mobileNewsUrl?: string;
  }>;
}

interface NaverMinutePoint {
  localDateTime?: string;
  currentPrice?: number;
  openPrice?: number;
  highPrice?: number;
  lowPrice?: number;
  accumulatedTradingVolume?: number;
}

interface NaverDayPoint {
  localDate?: string;
  closePrice?: number;
  openPrice?: number;
  highPrice?: number;
  lowPrice?: number;
  accumulatedTradingVolume?: number;
}

function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

async function fetchChart(code: string, range: ChartRange): Promise<ChartPoint[]> {
  try {
    if (range === "1D") {
      const raw = await fetchJson<NaverMinutePoint[]>(
        `https://api.stock.naver.com/chart/domestic/item/${code}/minute?periodType=day`
      );
      if (Array.isArray(raw) && raw.length > 0) {
        // Downsample smoothly to <= 80 points for crisp SVG rendering
        const step = Math.max(1, Math.floor(raw.length / 80));
        return raw
          .filter((_, idx) => idx % step === 0 || idx === raw.length - 1)
          .map((p) => {
            const dt = p.localDateTime || "";
            const label = dt.length >= 12 ? `${dt.slice(8, 10)}:${dt.slice(10, 12)}` : dt;
            const price = p.currentPrice ?? p.openPrice ?? 0;
            return {
              time: label,
              price,
              open: p.openPrice ?? price,
              high: p.highPrice ?? price,
              low: p.lowPrice ?? price,
              volume: p.accumulatedTradingVolume ?? 0,
            };
          });
      }
    }

    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (range === "3M" ? 95 : range === "1M" ? 35 : 14));
    const rawDay = await fetchJson<NaverDayPoint[]>(
      `https://api.stock.naver.com/chart/domestic/item/${code}/day?startDateTime=${formatYmd(start)}0000&endDateTime=${formatYmd(end)}2359`
    );
    if (!Array.isArray(rawDay)) return [];
    return rawDay.map((p) => {
      const d = p.localDate || "";
      const label = d.length === 8 ? `${d.slice(4, 6)}.${d.slice(6, 8)}` : d;
      const price = p.closePrice ?? 0;
      return {
        time: label,
        price,
        open: p.openPrice ?? price,
        high: p.highPrice ?? price,
        low: p.lowPrice ?? price,
        volume: p.accumulatedTradingVolume ?? 0,
      };
    });
  } catch {
    return [];
  }
}

function buildIssueSummary(
  name: string,
  changeRate: number,
  news: StockNewsItem[],
  trends: InvestorTrendItem[]
): string {
  const parts: string[] = [];
  if (news.length > 0) {
    const top = news[0];
    parts.push(`최근 주요 이슈: "${top.title}"`);
  }
  const latestTrend = trends[0];
  if (latestTrend) {
    const fSign = latestTrend.foreignBuy.startsWith("+")
      ? "외국인 순매수"
      : latestTrend.foreignBuy.startsWith("-")
      ? "외국인 순매도"
      : "외국인 보합";
    const oSign = latestTrend.organBuy.startsWith("+")
      ? "기관 순매수"
      : latestTrend.organBuy.startsWith("-")
      ? "기관 순매도"
      : "기관 보합";
    parts.push(`최근 집계(${latestTrend.date}) 기준 ${fSign}(${latestTrend.foreignBuy}주) · ${oSign}(${latestTrend.organBuy}주) 흐름을 보이고 있습니다.`);
  }
  if (parts.length === 0) {
    const dir = changeRate > 0 ? "강세" : changeRate < 0 ? "약세" : "보합";
    return `${name}은(는) 전일 대비 ${changeRate > 0 ? "+" : ""}${changeRate.toFixed(2)}% ${dir} 흐름을 기록 중입니다.`;
  }
  return parts.join(" ");
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  if (!/^[0-9A-Za-z]{4,10}$/.test(code)) {
    return NextResponse.json({ error: "Invalid stock code" }, { status: 400 });
  }

  const { searchParams } = new URL(req.url);
  const rangeParam = (searchParams.get("range") || "1D").toUpperCase() as ChartRange;
  const range: ChartRange = ["1D", "1M", "3M"].includes(rangeParam) ? rangeParam : "1D";

  try {
    const detail = await getOrSetCache<StockDetailResponse>(
      `domestic:detail:${code}:${range}`,
      5000,
      async () => {
        const [basic, integration, newsGroups, chart] = await Promise.all([
          fetchJson<NaverBasicRes>(`https://m.stock.naver.com/api/stock/${code}/basic`),
          fetchJson<NaverIntegrationRes>(
            `https://m.stock.naver.com/api/stock/${code}/integration`
          ),
          getOrSetCache<NaverNewsGroup[]>(`domestic:news:${code}`, 30000, () =>
            fetchJson<NaverNewsGroup[]>(
              `https://m.stock.naver.com/api/news/stock/${code}?pageSize=12&page=1`
            ).catch(() => [])
          ),
          getOrSetCache<ChartPoint[]>(`domestic:chart:${code}:${range}`, 15000, () =>
            fetchChart(code, range)
          ),
        ]);

        const infoMap = new Map<string, string>();
        for (const info of integration.totalInfos || []) {
          if (info.code && info.value) infoMap.set(info.code, info.value);
          if (info.key && info.value) infoMap.set(info.key, info.value);
        }

        const news: StockNewsItem[] = [];
        const seenTitles = new Set<string>();
        for (const grp of newsGroups || []) {
          for (const item of grp.items || []) {
            const title = decodeHtmlEntities(item.titleFull || item.title || "");
            if (!title || seenTitles.has(title)) continue;
            seenTitles.add(title);
            const url =
              item.mobileNewsUrl ||
              (item.officeId && item.articleId
                ? `https://n.news.naver.com/mnews/article/${item.officeId}/${item.articleId}`
                : `https://stock.naver.com/domestic/stock/${code}/news`);
            news.push({
              id: item.id || `${item.officeId}-${item.articleId}`,
              title,
              summary: decodeHtmlEntities(item.body || "").slice(0, 140),
              source: item.officeName || "뉴스",
              datetime: formatNaverDatetime(item.datetime || ""),
              url,
            });
            if (news.length >= 10) break;
          }
          if (news.length >= 10) break;
        }

        const investorTrends: InvestorTrendItem[] = (integration.dealTrendInfos || [])
          .slice(0, 5)
          .map((d) => ({
            date:
              d.bizdate && d.bizdate.length === 8
                ? `${d.bizdate.slice(4, 6)}.${d.bizdate.slice(6, 8)}`
                : d.bizdate || "-",
            foreignBuy: d.foreignerPureBuyQuant || "0",
            organBuy: d.organPureBuyQuant || "0",
            retailBuy: d.individualPureBuyQuant || "0",
            foreignHoldRatio: d.foreignerHoldRatio || "-",
          }));

        const researches: StockResearchItem[] = (integration.researches || [])
          .slice(0, 4)
          .map((r) => ({
            title: decodeHtmlEntities(r.tit || ""),
            broker: r.bnm || "증권사",
            date:
              r.wdt && r.wdt.length === 8
                ? `${r.wdt.slice(4, 6)}.${r.wdt.slice(6, 8)}`
                : r.wdt || "",
            targetPrice: r.targetPrice || "",
            url: `https://stock.naver.com/domestic/stock/${code}/research`,
          }));

        const name = basic.stockName || integration.stockName || code;
        const changeRate = parseNum(basic.fluctuationsRatio);

        return {
          code,
          name,
          market: basic.stockExchangeType?.name || "KRX",
          price: parseNum(basic.closePrice),
          changeAmt: parseNum(basic.compareToPreviousClosePrice),
          changeRate,
          marketStatus: basic.marketStatus || "CLOSE",
          tradedAt: basic.localTradedAt || new Date().toISOString(),
          naverUrl: basic.newPcUrl || `https://stock.naver.com/domestic/stock/${code}`,
          issueSummary: buildIssueSummary(name, changeRate, news, investorTrends),
          metrics: {
            prevClose: infoMap.get("lastClosePrice") || "-",
            open: infoMap.get("openPrice") || "-",
            high: infoMap.get("highPrice") || "-",
            low: infoMap.get("lowPrice") || "-",
            volume: infoMap.get("accumulatedTradingVolume") || "-",
            tradingValue: infoMap.get("accumulatedTradingValue") || "-",
            marketCap: infoMap.get("marketValue") || "-",
            foreignRate: infoMap.get("foreignRate") || "-",
            high52w: infoMap.get("highPriceOf52Weeks") || "-",
            low52w: infoMap.get("lowPriceOf52Weeks") || "-",
            per: infoMap.get("per") || infoMap.get("PER") || "N/A",
            pbr: infoMap.get("pbr") || infoMap.get("PBR") || "N/A",
          },
          consensus: integration.consensusInfo?.priceTargetMean
            ? {
                targetPrice: integration.consensusInfo.priceTargetMean,
                meanRating: integration.consensusInfo.recommMean || "-",
              }
            : null,
          investorTrends,
          researches,
          news,
          chart,
          range,
        };
      }
    );

    return NextResponse.json(detail, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load stock detail";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
