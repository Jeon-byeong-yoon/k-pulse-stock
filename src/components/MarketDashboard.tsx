"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronRight,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Search,
  Star,
  Sun,
} from "lucide-react";
import {
  DomesticStockItem,
  InvestorBuyResponse,
  MarketType,
  SortType,
  Top25Response,
  UsMarketResponse,
  WeeklyIssuesResponse,
} from "@/types/market";
import BriefingModal, { BriefingTab } from "./BriefingModal";
import StockDetailDrawer from "./StockDetailDrawer";

const REFRESH_SECONDS = 5;

const SORT_OPTIONS: { key: SortType; label: string }[] = [
  { key: "priceTop", label: "거래대금 상위" },
  { key: "marketValue", label: "시가총액 상위" },
  { key: "up", label: "상승률 상위" },
  { key: "down", label: "하락률 상위" },
  { key: "quantTop", label: "거래량 상위" },
];

function rateColor(rate: number) {
  if (rate > 0) return "text-[#F04452]";
  if (rate < 0) return "text-[#3182F6]";
  return "text-slate-400";
}

function rateBadge(rate: number) {
  if (rate > 0) return "bg-[#F04452]/12 text-[#F04452]";
  if (rate < 0) return "bg-[#3182F6]/12 text-[#3182F6]";
  return "bg-slate-200 dark:bg-slate-700 text-slate-500";
}

export default function MarketDashboard() {
  const [activeView, setActiveView] = useState<MarketType | "WATCHLIST">("KOSPI");
  const [sort, setSort] = useState<SortType>("priceTop");
  const [search, setSearch] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [countdown, setCountdown] = useState(REFRESH_SECONDS);
  const [isDark, setIsDark] = useState(true);

  const [topData, setTopData] = useState<Top25Response | null>(null);
  const [cachedByCode, setCachedByCode] = useState<Record<string, DomesticStockItem>>({});
  const [loadingTop, setLoadingTop] = useState(true);
  const [topError, setTopError] = useState<string | null>(null);

  const [usData, setUsData] = useState<UsMarketResponse | null>(null);
  const [weeklyData, setWeeklyData] = useState<WeeklyIssuesResponse | null>(null);
  const [investorData, setInvestorData] = useState<InvestorBuyResponse | null>(null);

  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [briefingTab, setBriefingTab] = useState<BriefingTab | null>(null);
  const [watchlist, setWatchlist] = useState<string[]>(["005930", "000660", "196170"]);

  // Track real tick flashes and rank deltas
  const prevPriceRef = useRef<Record<string, number>>({});
  const prevRankRef = useRef<Record<string, number>>({});
  const [flashMap, setFlashMap] = useState<Record<string, "up" | "down">>({});
  const [rankDeltaMap, setRankDeltaMap] = useState<Record<string, number>>({});

  // Load saved watchlist from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("kpulse_watchlist");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setWatchlist(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleWatchlist = useCallback((code: string) => {
    setWatchlist((prev) => {
      const next = prev.includes(code)
        ? prev.filter((c) => c !== code)
        : [...prev, code];
      try {
        localStorage.setItem("kpulse_watchlist", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const marketForQuery: MarketType = activeView === "KOSDAQ" ? "KOSDAQ" : "KOSPI";

  const fetchTop25 = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoadingTop(true);
        setTopError(null);
      }
      try {
        const res = await fetch(
          `/api/domestic/top25?market=${marketForQuery}&sort=${sort}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("실시간 시세를 불러오지 못했습니다.");
        const json = (await res.json()) as Top25Response;

        // Compute flash highlights & rank changes against previous snapshot
        const nextFlash: Record<string, "up" | "down"> = {};
        const nextRankDelta: Record<string, number> = {};
        const keyPrefix = `${marketForQuery}:${sort}:`;

        for (const s of json.stocks) {
          const prevP = prevPriceRef.current[s.code];
          if (prevP !== undefined && prevP !== s.price) {
            nextFlash[s.code] = s.price > prevP ? "up" : "down";
          }
          prevPriceRef.current[s.code] = s.price;

          const rKey = keyPrefix + s.code;
          const prevR = prevRankRef.current[rKey];
          if (prevR !== undefined && prevR !== s.rank) {
            nextRankDelta[s.code] = prevR - s.rank; // positive means moved up
          }
          prevRankRef.current[rKey] = s.rank;
        }

        setFlashMap(nextFlash);
        setRankDeltaMap(nextRankDelta);
        setTopData(json);
        setCachedByCode((prev) => {
          const updated = { ...prev };
          for (const s of json.stocks) updated[s.code] = s;
          return updated;
        });
        setTopError(null);
      } catch (err) {
        if (!silent) {
          setTopError(err instanceof Error ? err.message : "네트워크 오류");
        }
      } finally {
        if (!silent) setLoadingTop(false);
      }
    },
    [marketForQuery, sort]
  );

  const fetchBriefings = useCallback(async () => {
    try {
      const [usRes, wkRes, invRes] = await Promise.all([
        fetch("/api/us-market", { cache: "no-store" }),
        fetch("/api/weekly-issues", { cache: "no-store" }),
        fetch("/api/domestic/investor-buy", { cache: "no-store" }),
      ]);
      if (usRes.ok) setUsData((await usRes.json()) as UsMarketResponse);
      if (wkRes.ok) setWeeklyData((await wkRes.json()) as WeeklyIssuesResponse);
      if (invRes.ok) setInvestorData((await invRes.json()) as InvestorBuyResponse);
    } catch {
      // ignore transient briefing errors
    }
  }, []);

  const fetchInvestorOnly = useCallback(async () => {
    try {
      const res = await fetch("/api/domestic/investor-buy", { cache: "no-store" });
      if (res.ok) setInvestorData((await res.json()) as InvestorBuyResponse);
    } catch {
      // ignore
    }
  }, []);

  // Fetch on market/sort change
  useEffect(() => {
    setCountdown(REFRESH_SECONDS);
    fetchTop25(false);
  }, [fetchTop25]);

  // Fetch US, Weekly & Investor briefings on mount + periodic refresh
  useEffect(() => {
    fetchBriefings();
    const timerBrief = setInterval(fetchBriefings, 300_000);
    const timerInv = setInterval(() => {
      if (document.visibilityState === "visible") fetchInvestorOnly();
    }, 30_000);
    return () => {
      clearInterval(timerBrief);
      clearInterval(timerInv);
    };
  }, [fetchBriefings, fetchInvestorOnly]);

  // Continuous real-time 5-second auto-refresh countdown
  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchTop25(true);
          return REFRESH_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchTop25]);

  // Immediately refresh when user returns to the browser tab
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && autoRefresh) {
        fetchTop25(true);
        setCountdown(REFRESH_SECONDS);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [autoRefresh, fetchTop25]);

  // Close overlays on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedCode(null);
        setBriefingTab(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
  };

  const displayedStocks = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list: DomesticStockItem[] = [];
    if (activeView === "WATCHLIST") {
      list = watchlist
        .map((c) => cachedByCode[c])
        .filter((s): s is DomesticStockItem => Boolean(s));
    } else {
      list = topData?.stocks || [];
    }
    if (!q) return list;
    return list.filter(
      (s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)
    );
  }, [activeView, watchlist, cachedByCode, topData, search]);

  const isMarketOpen = topData?.marketStatus === "OPEN";
  const lastUpdatedText = topData?.updatedAt
    ? new Date(topData.updatedAt).toTimeString().slice(0, 8)
    : "--:--:--";

  const hasOverlay = Boolean(selectedCode || briefingTab);

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      {/* Sticky Clean Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0D1015]/95 backdrop-blur-md border-b border-slate-200/90 dark:border-[#1E2430]">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div className="h-16 flex items-center justify-between gap-4">
            {/* Brand + Live Status */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F04452] to-[#3182F6] flex items-center justify-center text-white font-extrabold text-sm shadow-sm">
                KP
              </div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-extrabold text-lg tracking-tight">K-Pulse</h1>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                    isMarketOpen
                      ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                      : "bg-slate-200/80 dark:bg-[#1E2431] text-slate-500 dark:text-slate-400"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isMarketOpen && autoRefresh
                        ? "bg-emerald-500 animate-pulse"
                        : isMarketOpen
                        ? "bg-amber-500"
                        : "bg-slate-400"
                    }`}
                  />
                  {isMarketOpen ? "실시간 LIVE" : "장 마감"}
                </span>
              </div>
            </div>

            {/* Center: Market Indices (Desktop) */}
            {topData?.indices && (
              <div className="hidden lg:flex items-center gap-5 text-sm tabular">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">코스피</span>
                  <span className="font-bold">{topData.indices.kospi.price}</span>
                  <span
                    className={`text-xs font-bold px-1.5 py-0.5 rounded ${rateBadge(
                      topData.indices.kospi.changeRate
                    )}`}
                  >
                    {topData.indices.kospi.changeRate > 0 ? "+" : ""}
                    {topData.indices.kospi.changeRate.toFixed(2)}%
                  </span>
                </div>
                <div className="w-px h-4 bg-slate-200 dark:bg-[#232A37]" />
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">코스닥</span>
                  <span className="font-bold">{topData.indices.kosdaq.price}</span>
                  <span
                    className={`text-xs font-bold px-1.5 py-0.5 rounded ${rateBadge(
                      topData.indices.kosdaq.changeRate
                    )}`}
                  >
                    {topData.indices.kosdaq.changeRate > 0 ? "+" : ""}
                    {topData.indices.kosdaq.changeRate.toFixed(2)}%
                  </span>
                </div>
                <div className="w-px h-4 bg-slate-200 dark:bg-[#232A37]" />
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">환율</span>
                  <span className="font-bold">{topData.indices.usdkrw.price}</span>
                  <span
                    className={`text-xs font-semibold ${rateColor(
                      topData.indices.usdkrw.changeRate
                    )}`}
                  >
                    {topData.indices.usdkrw.changeRate > 0 ? "+" : ""}
                    {topData.indices.usdkrw.changeRate.toFixed(2)}%
                  </span>
                </div>
              </div>
            )}

            {/* Right Controls */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 tabular bg-slate-100 dark:bg-[#161B24] px-3 py-2 rounded-xl">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {lastUpdatedText}
                </span>
                {autoRefresh && <span className="text-slate-400">· {countdown}초</span>}
              </div>
              <button
                onClick={() => setAutoRefresh((v) => !v)}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#161B24] dark:hover:bg-[#1F2633] transition"
                title={autoRefresh ? "자동 갱신 일시정지" : "자동 갱신 재개"}
              >
                {autoRefresh ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <button
                onClick={() => {
                  setCountdown(REFRESH_SECONDS);
                  fetchTop25(true);
                  fetchBriefings();
                }}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#161B24] dark:hover:bg-[#1F2633] transition"
                title="지금 새로고침"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                onClick={toggleTheme}
                className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#161B24] dark:hover:bg-[#1F2633] transition"
                title="다크/라이트 모드 전환"
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Mobile/Tablet Index Strip */}
          {topData?.indices && (
            <div className="lg:hidden pb-2.5 flex items-center gap-4 overflow-x-auto no-scrollbar text-xs tabular">
              <span className="shrink-0">
                <span className="text-slate-400 mr-1">코스피</span>
                <b className="mr-1">{topData.indices.kospi.price}</b>
                <b className={rateColor(topData.indices.kospi.changeRate)}>
                  {topData.indices.kospi.changeRate > 0 ? "+" : ""}
                  {topData.indices.kospi.changeRate.toFixed(2)}%
                </b>
              </span>
              <span className="shrink-0">
                <span className="text-slate-400 mr-1">코스닥</span>
                <b className="mr-1">{topData.indices.kosdaq.price}</b>
                <b className={rateColor(topData.indices.kosdaq.changeRate)}>
                  {topData.indices.kosdaq.changeRate > 0 ? "+" : ""}
                  {topData.indices.kosdaq.changeRate.toFixed(2)}%
                </b>
              </span>
              <span className="shrink-0">
                <span className="text-slate-400 mr-1">환율</span>
                <b className="mr-1">{topData.indices.usdkrw.price}</b>
                <b className={rateColor(topData.indices.usdkrw.changeRate)}>
                  {topData.indices.usdkrw.changeRate > 0 ? "+" : ""}
                  {topData.indices.usdkrw.changeRate.toFixed(2)}%
                </b>
              </span>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* 4 SLIM CLICKABLE BANNERS (Foreign Buy + Institution Buy + US Market + Weekly Issues) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Banner 1: Foreign Net Buying */}
          <button
            onClick={() => {
              setSelectedCode(null);
              setBriefingTab("foreign");
            }}
            className="group text-left w-full rounded-2xl bg-white dark:bg-[#151A23] hover:bg-slate-50 dark:hover:bg-[#1B222E] border border-slate-200/90 dark:border-[#232A37] hover:border-slate-300 dark:hover:border-slate-600 px-4 py-3.5 flex items-center justify-between gap-2.5 transition shadow-sm"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-base leading-none">🌍</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  외국인 순매수
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#F04452]/12 text-[#F04452] shrink-0">
                  {marketForQuery === "KOSDAQ" ? "코스닥" : "코스피"}
                </span>
              </div>
              {investorData ? (
                <div className="text-xs tabular text-slate-600 dark:text-slate-300 truncate">
                  {(investorData.foreign[marketForQuery] || [])
                    .slice(0, 2)
                    .map((x, i) => (
                      <span key={x.code} className={i > 0 ? "ml-2" : ""}>
                        <b className="text-slate-800 dark:text-slate-100">{x.name}</b>{" "}
                        <b className="text-[#F04452]">{x.netBuyAmountText}</b>
                      </span>
                    ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400">외국인 수급 조회 중...</div>
              )}
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white shrink-0 transition" />
          </button>

          {/* Banner 2: Institution Net Buying */}
          <button
            onClick={() => {
              setSelectedCode(null);
              setBriefingTab("institution");
            }}
            className="group text-left w-full rounded-2xl bg-white dark:bg-[#151A23] hover:bg-slate-50 dark:hover:bg-[#1B222E] border border-slate-200/90 dark:border-[#232A37] hover:border-slate-300 dark:hover:border-slate-600 px-4 py-3.5 flex items-center justify-between gap-2.5 transition shadow-sm"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-base leading-none">🏛️</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  기관 순매수
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                  {marketForQuery === "KOSDAQ" ? "코스닥" : "코스피"}
                </span>
              </div>
              {investorData ? (
                <div className="text-xs tabular text-slate-600 dark:text-slate-300 truncate">
                  {(investorData.institution[marketForQuery] || [])
                    .slice(0, 2)
                    .map((x, i) => (
                      <span key={x.code} className={i > 0 ? "ml-2" : ""}>
                        <b className="text-slate-800 dark:text-slate-100">{x.name}</b>{" "}
                        <b className="text-[#F04452]">{x.netBuyAmountText}</b>
                      </span>
                    ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400">기관 수급 조회 중...</div>
              )}
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white shrink-0 transition" />
          </button>

          {/* Banner 3: US Market */}
          <button
            onClick={() => {
              setSelectedCode(null);
              setBriefingTab("us");
            }}
            className="group text-left w-full rounded-2xl bg-white dark:bg-[#151A23] hover:bg-slate-50 dark:hover:bg-[#1B222E] border border-slate-200/90 dark:border-[#232A37] hover:border-slate-300 dark:hover:border-slate-600 px-4 py-3.5 flex items-center justify-between gap-2.5 transition shadow-sm"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-base leading-none">🇺🇸</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  전날 미국 증시
                </span>
              </div>
              {usData ? (
                <div className="flex items-center gap-2 text-xs tabular text-slate-600 dark:text-slate-300 truncate">
                  {usData.indices.slice(0, 2).map((idx) => (
                    <span key={idx.symbol} className="shrink-0">
                      {idx.name === "NASDAQ" ? "나스닥" : "S&P"}{" "}
                      <b className={rateColor(idx.changeRate)}>
                        {idx.changeRate > 0 ? "+" : ""}
                        {idx.changeRate.toFixed(2)}%
                      </b>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400">미국 증시 조회 중...</div>
              )}
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white shrink-0 transition" />
          </button>

          {/* Banner 4: Weekly Issues & Schedule */}
          <button
            onClick={() => {
              setSelectedCode(null);
              setBriefingTab("weekly");
            }}
            className="group text-left w-full rounded-2xl bg-white dark:bg-[#151A23] hover:bg-slate-50 dark:hover:bg-[#1B222E] border border-slate-200/90 dark:border-[#232A37] hover:border-slate-300 dark:hover:border-slate-600 px-4 py-3.5 flex items-center justify-between gap-2.5 transition shadow-sm"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="text-base leading-none">📅</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  이번주 주요 이슈
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                {weeklyData?.hotIssues[0]?.title ||
                  weeklyData?.scheduleEvents[0]?.title ||
                  "주간 일정·이슈 조회 중..."}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white shrink-0 transition" />
          </button>
        </section>

        {/* MAIN FOCUS: DOMESTIC KOSPI / KOSDAQ TOP 25 BOARD */}
        <section className="bg-white dark:bg-[#151A23] rounded-2xl border border-slate-200/90 dark:border-[#232A37] shadow-sm overflow-hidden">
          {/* Controls Header */}
          <div className="p-4 sm:p-6 border-b border-slate-200/80 dark:border-[#232A37] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Market Tabs */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveView("KOSPI")}
                  className={`px-4 py-2.5 rounded-xl text-sm sm:text-base font-bold transition ${
                    activeView === "KOSPI"
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "bg-slate-100 dark:bg-[#1D2330] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#252D3D]"
                  }`}
                >
                  코스피 Top 25
                </button>
                <button
                  onClick={() => setActiveView("KOSDAQ")}
                  className={`px-4 py-2.5 rounded-xl text-sm sm:text-base font-bold transition ${
                    activeView === "KOSDAQ"
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "bg-slate-100 dark:bg-[#1D2330] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#252D3D]"
                  }`}
                >
                  코스닥 Top 25
                </button>
                <button
                  onClick={() => setActiveView("WATCHLIST")}
                  className={`px-3.5 py-2.5 rounded-xl text-sm font-bold transition flex items-center gap-1.5 ${
                    activeView === "WATCHLIST"
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "bg-slate-100 dark:bg-[#1D2330] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#252D3D]"
                  }`}
                >
                  <Star className="w-4 h-4 text-amber-400" fill="currentColor" />
                  <span className="hidden sm:inline">관심</span>
                  <span className="text-xs px-1.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400">
                    {watchlist.length}
                  </span>
                </button>
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="종목명, 종목코드 검색..."
                  className="w-full pl-9 pr-3.5 py-2.5 rounded-xl text-sm bg-slate-100 dark:bg-[#0E1218] border border-transparent focus:border-slate-400 dark:focus:border-slate-500 outline-none transition"
                />
              </div>
            </div>

            {/* Sort Chips */}
            {activeView !== "WATCHLIST" && (
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => setSort(opt.key)}
                      className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-semibold shrink-0 transition ${
                        sort === opt.key
                          ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-bold"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#1D2330] dark:text-slate-300 dark:hover:bg-[#262E3E]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <span className="hidden lg:inline text-xs text-slate-400 shrink-0">
                  종목을 클릭하면 차트·현황·최신 이슈가 열립니다
                </span>
              </div>
            )}
          </div>

          {/* Spacious Top 25 Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-xs font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-[#232A37] bg-slate-50/80 dark:bg-[#11151C]">
                  <th className="py-3.5 pl-5 pr-2 w-14 text-center">순위</th>
                  <th className="py-3.5 px-3">종목명</th>
                  <th className="py-3.5 px-4 text-right">현재가</th>
                  <th className="py-3.5 px-4 text-right">등락률</th>
                  <th className="py-3.5 px-4 text-right hidden sm:table-cell">거래대금</th>
                  <th className="py-3.5 px-4 text-right hidden xl:table-cell">시가총액</th>
                  <th className="py-3.5 px-4 text-center hidden md:table-cell w-28">당일 추이</th>
                  <th className="py-3.5 pl-2 pr-5 text-right w-20" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1F2532] tabular">
                {loadingTop && !topData ? (
                  Array.from({ length: 10 }).map((_, idx) => (
                    <tr key={idx} className="animate-pulse">
                      <td className="py-4 pl-5 pr-2 text-center">
                        <div className="h-4 w-6 mx-auto rounded bg-slate-200 dark:bg-[#222836]" />
                      </td>
                      <td className="py-4 px-3">
                        <div className="h-4 w-32 rounded bg-slate-200 dark:bg-[#222836]" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-4 w-20 ml-auto rounded bg-slate-200 dark:bg-[#222836]" />
                      </td>
                      <td className="py-4 px-4">
                        <div className="h-6 w-16 ml-auto rounded bg-slate-200 dark:bg-[#222836]" />
                      </td>
                      <td className="py-4 px-4 hidden sm:table-cell">
                        <div className="h-4 w-16 ml-auto rounded bg-slate-200 dark:bg-[#222836]" />
                      </td>
                      <td className="py-4 px-4 hidden xl:table-cell">
                        <div className="h-4 w-16 ml-auto rounded bg-slate-200 dark:bg-[#222836]" />
                      </td>
                      <td className="py-4 px-4 hidden md:table-cell">
                        <div className="h-6 w-20 mx-auto rounded bg-slate-200 dark:bg-[#222836]" />
                      </td>
                      <td className="py-4 pl-2 pr-5" />
                    </tr>
                  ))
                ) : topError && !topData ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center text-sm text-rose-500">
                      {topError}
                      <button
                        onClick={() => fetchTop25(false)}
                        className="ml-3 px-3 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
                      >
                        다시 시도
                      </button>
                    </td>
                  </tr>
                ) : displayedStocks.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center text-sm text-slate-400">
                      {activeView === "WATCHLIST"
                        ? "등록된 관심종목이 아직 로드되지 않았거나 없습니다. 코스피/코스닥 탭에서 별표(★)를 눌러 추가해 보세요."
                        : "검색 결과가 없습니다."}
                    </td>
                  </tr>
                ) : (
                  displayedStocks.map((s, idx) => {
                    const rank = activeView === "WATCHLIST" ? idx + 1 : s.rank;
                    const isStarred = watchlist.includes(s.code);
                    const isSelected = selectedCode === s.code;
                    const flash = flashMap[s.code];
                    const delta = rankDeltaMap[s.code] || 0;

                    return (
                      <tr
                        key={`${s.code}-${flash || "n"}`}
                        onClick={() => {
                          setBriefingTab(null);
                          setSelectedCode(s.code);
                        }}
                        className={`cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#1B212D] ${
                          isSelected ? "bg-indigo-50/70 dark:bg-indigo-500/10" : ""
                        } ${flash === "up" ? "flash-up" : flash === "down" ? "flash-down" : ""}`}
                      >
                        <td className="py-4 pl-5 pr-2 text-center">
                          <div
                            className={`font-extrabold text-sm ${
                              rank <= 3
                                ? "text-slate-900 dark:text-white"
                                : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {rank}
                          </div>
                          {delta !== 0 && (
                            <div
                              className={`text-[10px] leading-none mt-0.5 font-bold ${
                                delta > 0 ? "text-[#F04452]" : "text-[#3182F6]"
                              }`}
                            >
                              {delta > 0 ? `▲${delta}` : `▼${Math.abs(delta)}`}
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-3">
                          <div className="flex items-center gap-2.5">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleWatchlist(s.code);
                              }}
                              className={`transition ${
                                isStarred
                                  ? "text-amber-400"
                                  : "text-slate-300 dark:text-slate-600 hover:text-amber-400"
                              }`}
                              title="관심종목"
                            >
                              <Star
                                className="w-4 h-4"
                                fill={isStarred ? "currentColor" : "none"}
                              />
                            </button>
                            <div className="min-w-0">
                              <div className="font-bold text-[15px] text-slate-900 dark:text-white truncate">
                                {s.name}
                              </div>
                              <div className="text-xs text-slate-400 mt-0.5">
                                {s.code}{" "}
                                <span className="sm:hidden">· 거래대금 {s.tradingValueText}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 text-right font-bold text-[15px] text-slate-900 dark:text-white">
                          {s.price.toLocaleString("ko-KR")}
                          <span className="text-xs font-normal text-slate-400 ml-0.5">원</span>
                        </td>

                        <td className="py-4 px-4 text-right">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg font-bold text-xs sm:text-sm ${rateBadge(
                              s.changeRate
                            )}`}
                          >
                            {s.changeRate > 0 ? "+" : ""}
                            {s.changeRate.toFixed(2)}%
                          </span>
                        </td>

                        <td className="py-4 px-4 text-right hidden sm:table-cell font-semibold text-sm text-slate-700 dark:text-slate-200">
                          {s.tradingValueText}
                        </td>

                        <td className="py-4 px-4 text-right hidden xl:table-cell text-sm text-slate-500 dark:text-slate-400">
                          {s.marketCapText}
                        </td>

                        <td className="py-4 px-4 text-center hidden md:table-cell">
                          {s.miniChartUrl ? (
                            <img
                              src={s.miniChartUrl}
                              alt={`${s.name} 당일 흐름`}
                              className="h-7 w-20 object-contain mx-auto opacity-90"
                              loading="lazy"
                            />
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>

                        <td className="py-4 pl-2 pr-5 text-right">
                          <span className="inline-flex items-center px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-[#202634] text-slate-600 dark:text-slate-300">
                            상세 ›
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Mobile Bottom App Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#131720]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#232A37] px-1 py-2 flex items-center justify-around text-[11px]">
        <button
          onClick={() => {
            setBriefingTab(null);
            setSelectedCode(null);
            setActiveView("KOSPI");
          }}
          className={`flex flex-col items-center gap-0.5 px-2 ${
            !briefingTab && activeView !== "WATCHLIST"
              ? "text-slate-900 dark:text-white font-bold"
              : "text-slate-500 dark:text-slate-400 font-medium"
          }`}
        >
          <span className="text-base">📊</span>
          <span>Top 25</span>
        </button>
        <button
          onClick={() => {
            setSelectedCode(null);
            setBriefingTab("foreign");
          }}
          className={`flex flex-col items-center gap-0.5 px-2 ${
            briefingTab === "foreign" || briefingTab === "institution"
              ? "text-slate-900 dark:text-white font-bold"
              : "text-slate-500 dark:text-slate-400 font-medium"
          }`}
        >
          <span className="text-base">🌍</span>
          <span>외인·기관</span>
        </button>
        <button
          onClick={() => {
            setSelectedCode(null);
            setBriefingTab("us");
          }}
          className={`flex flex-col items-center gap-0.5 px-2 ${
            briefingTab === "us"
              ? "text-slate-900 dark:text-white font-bold"
              : "text-slate-500 dark:text-slate-400 font-medium"
          }`}
        >
          <span className="text-base">🇺🇸</span>
          <span>미국</span>
        </button>
        <button
          onClick={() => {
            setSelectedCode(null);
            setBriefingTab("weekly");
          }}
          className={`flex flex-col items-center gap-0.5 px-2 ${
            briefingTab === "weekly"
              ? "text-slate-900 dark:text-white font-bold"
              : "text-slate-500 dark:text-slate-400 font-medium"
          }`}
        >
          <span className="text-base">📅</span>
          <span>이슈</span>
        </button>
        <button
          onClick={() => {
            setBriefingTab(null);
            setSelectedCode(null);
            setActiveView("WATCHLIST");
          }}
          className={`flex flex-col items-center gap-0.5 px-2 ${
            !briefingTab && activeView === "WATCHLIST"
              ? "text-slate-900 dark:text-white font-bold"
              : "text-slate-500 dark:text-slate-400 font-medium"
          }`}
        >
          <span className="text-base">★</span>
          <span>관심</span>
        </button>
      </nav>

      {/* Backdrop for Modals/Drawers */}
      {hasOverlay && (
        <div
          onClick={() => {
            setSelectedCode(null);
            setBriefingTab(null);
          }}
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px]"
        />
      )}

      {/* US Market, Weekly & Investor Net Buy Briefing Modal */}
      <BriefingModal
        openTab={briefingTab}
        onSwitchTab={(tab) => setBriefingTab(tab)}
        onClose={() => setBriefingTab(null)}
        usData={usData}
        weeklyData={weeklyData}
        investorData={investorData}
        onJumpToStock={(code) => {
          setBriefingTab(null);
          setSelectedCode(code);
        }}
      />

      {/* Stock Detail Slide-Over Drawer */}
      <StockDetailDrawer
        code={selectedCode}
        isWatchlisted={selectedCode ? watchlist.includes(selectedCode) : false}
        onToggleWatchlist={toggleWatchlist}
        onClose={() => setSelectedCode(null)}
      />
    </div>
  );
}
