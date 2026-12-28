import { NextResponse } from "next/server";
import { getOrSetCache } from "@/lib/cache";
import { InvestorBuyItem, InvestorBuyResponse, MarketType } from "@/types/market";

interface DaumInvestorPurchaseRes {
  data?: {
    BUY?: Array<{
      rank?: number;
      name?: string;
      symbolCode?: string;
      tradePrice?: number;
      changePrice?: number;
      changeRate?: number;
      straightPurchaseVolume?: number;
      straightPurchasePrice?: number;
    }>;
  };
}

const DAUM_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  Referer: "https://finance.daum.net/domestic/influential_investors",
};

const EXCLUDED_NAME_PATTERN =
  /(\bETF\b|\bETN\b|선물|인버스|레버리지|스팩|\bSPAC\b|2X|3X|^KODEX\s|^TIGER\s|^ACE\s|^RISE\s|^KBSTAR\s|^SOL\s|^PLUS\s|^HANARO\s|^KOSEF\s|^ARIRANG\s|^TIMEFOLIO\s|^KIWOOM\s|^KINDEX\s|^WOORI\s|^TREX\s)/i;

function formatNetBuyAmount(won: number): string {
  const abs = Math.abs(won);
  const sign = won > 0 ? "+" : won < 0 ? "-" : "";
  const eok = abs / 100_000_000;
  if (eok >= 10000) {
    return `${sign}${(eok / 10000).toFixed(2)}조`;
  }
  if (eok >= 1) {
    return `${sign}${Math.round(eok).toLocaleString("ko-KR")}억`;
  }
  return `${sign}${Math.round(abs / 10000).toLocaleString("ko-KR")}만`;
}

async function fetchDaumInvestorBuy(
  market: MarketType,
  investorType: "FOREIGN" | "INSTITUTION"
): Promise<InvestorBuyItem[]> {
  const collected: InvestorBuyItem[] = [];
  const seen = new Set<string>();

  for (let page = 1; page <= 2 && collected.length < 20; page++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const url = `https://finance.daum.net/api/trend/investor_purchase?market=${market}&investorType=${investorType}&tradeType=BUY&page=${page}&perPage=30`;
      const res = await fetch(url, {
        headers: DAUM_HEADERS,
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) break;
      const json = (await res.json()) as DaumInvestorPurchaseRes;
      const rows = json.data?.BUY || [];
      if (rows.length === 0) break;

      for (const r of rows) {
        const name = (r.name || "").trim();
        const rawCode = (r.symbolCode || "").replace(/^A/, "").trim();
        if (!name || !rawCode || seen.has(rawCode)) continue;
        if (EXCLUDED_NAME_PATTERN.test(name)) continue;

        seen.add(rawCode);
        const netWon = Number(r.straightPurchasePrice || 0);
        const ratePct = Number(r.changeRate || 0) * 100;

        collected.push({
          rank: collected.length + 1,
          code: rawCode,
          name,
          market,
          price: Math.round(Number(r.tradePrice || 0)),
          changeAmt: Math.round(Number(r.changePrice || 0)),
          changeRate: Number(ratePct.toFixed(2)),
          netBuyAmountRaw: netWon,
          netBuyAmountText: formatNetBuyAmount(netWon),
          netBuyVolume: Math.round(Number(r.straightPurchaseVolume || 0)),
        });

        if (collected.length >= 20) break;
      }
    } catch {
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  return collected;
}

export async function GET() {
  try {
    const payload = await getOrSetCache<InvestorBuyResponse>(
      "domestic:investor-buy:all",
      30000,
      async () => {
        const [kospiForeign, kosdaqForeign, kospiInst, kosdaqInst] = await Promise.all([
          fetchDaumInvestorBuy("KOSPI", "FOREIGN"),
          fetchDaumInvestorBuy("KOSDAQ", "FOREIGN"),
          fetchDaumInvestorBuy("KOSPI", "INSTITUTION"),
          fetchDaumInvestorBuy("KOSDAQ", "INSTITUTION"),
        ]);

        return {
          updatedAt: new Date().toISOString(),
          foreign: {
            KOSPI: kospiForeign,
            KOSDAQ: kosdaqForeign,
          },
          institution: {
            KOSPI: kospiInst,
            KOSDAQ: kosdaqInst,
          },
        };
      }
    );

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load investor purchase rankings";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
