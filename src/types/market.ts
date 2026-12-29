export type MarketType = "KOSPI" | "KOSDAQ";
export type SortType = "priceTop" | "marketValue" | "up" | "down" | "quantTop";
export type ChartRange = "1D" | "1M" | "3M";

export interface DomesticStockItem {
  rank: number;
  code: string;
  name: string;
  market: MarketType;
  price: number;
  changeAmt: number;
  changeRate: number;
  volume: number;
  tradingValueRaw: number;
  tradingValueText: string;
  marketCapRaw: number;
  marketCapText: string;
  marketStatus: string;
  tradedAt: string;
  miniChartUrl: string;
  logoUrl: string;
  naverUrl: string;
}

export interface MarketIndexSummary {
  code: string;
  name: string;
  price: string;
  changeAmt: string;
  changeRate: number;
  status: string;
  tradedAt: string;
}

export interface Top25Response {
  market: MarketType;
  sort: SortType;
  updatedAt: string;
  marketStatus: string;
  indices: {
    kospi: MarketIndexSummary;
    kosdaq: MarketIndexSummary;
    usdkrw: MarketIndexSummary;
  };
  stocks: DomesticStockItem[];
}

export interface ChartPoint {
  time: string;
  price: number;
  open: number;
  high: number;
  low: number;
  volume: number;
}

export interface StockNewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  datetime: string;
  url: string;
}

export interface InvestorTrendItem {
  date: string;
  foreignBuy: string;
  organBuy: string;
  retailBuy: string;
  foreignHoldRatio: string;
}

export interface StockResearchItem {
  title: string;
  broker: string;
  date: string;
  targetPrice: string;
  url: string;
}

export interface StockDetailResponse {
  code: string;
  name: string;
  market: string;
  price: number;
  changeAmt: number;
  changeRate: number;
  marketStatus: string;
  tradedAt: string;
  naverUrl: string;
  issueSummary: string;
  metrics: {
    prevClose: string;
    open: string;
    high: string;
    low: string;
    volume: string;
    tradingValue: string;
    marketCap: string;
    foreignRate: string;
    high52w: string;
    low52w: string;
    per: string;
    pbr: string;
  };
  consensus: {
    targetPrice: string;
    meanRating: string;
  } | null;
  investorTrends: InvestorTrendItem[];
  researches: StockResearchItem[];
  news: StockNewsItem[];
  chart: ChartPoint[];
  range: ChartRange;
}

export interface UsQuoteItem {
  symbol: string;
  name: string;
  price: string;
  changeAmt: string;
  changeRate: number;
  tradedAt: string;
  highlight?: boolean;
}

export interface UsSummaryLine {
  label: string;
  text: string;
  tone: "up" | "down" | "neutral";
  relatedStocks?: { code: string; name: string }[];
}

export interface NewsHeadline {
  title: string;
  summary?: string;
  source: string;
  publishedAt: string;
  url: string;
  tag?: string;
  relatedStocks?: { code: string; name: string }[];
}

export interface UsMarketResponse {
  updatedAt: string;
  marketDate: string;
  sentimentLabel: string;
  sentimentTone: "up" | "down" | "neutral";
  indices: UsQuoteItem[];
  macro: UsQuoteItem[];
  bigTech: UsQuoteItem[];
  summaryLines: UsSummaryLine[];
  headlines: NewsHeadline[];
}

export interface WeeklyEventItem {
  id: string;
  dateLabel: string;
  flag: string;
  title: string;
  summary: string;
  impact: "높음" | "중요" | "참고";
  source: string;
  url?: string;
  relatedStocks: { code: string; name: string }[];
}

export interface WeeklyIssuesResponse {
  updatedAt: string;
  weekLabel: string;
  scheduleEvents: WeeklyEventItem[];
  hotIssues: NewsHeadline[];
}

export interface InvestorBuyItem {
  rank: number;
  code: string;
  name: string;
  market: MarketType;
  price: number;
  changeAmt: number;
  changeRate: number;
  netBuyAmountRaw: number;
  netBuyAmountText: string;
  netBuyVolume: number;
}

export interface InvestorBuyResponse {
  updatedAt: string;
  foreign: {
    KOSPI: InvestorBuyItem[];
    KOSDAQ: InvestorBuyItem[];
  };
  institution: {
    KOSPI: InvestorBuyItem[];
    KOSDAQ: InvestorBuyItem[];
  };
}

export interface SearchStockItem {
  code: string;
  name: string;
  market: MarketType;
  price: number;
  changeAmt: number;
  changeRate: number;
  tradingValueText: string;
  marketCapText: string;
}
