"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Star, X } from "lucide-react";
import { ChartPoint, ChartRange, StockDetailResponse } from "@/types/market";

interface StockDetailDrawerProps {
  code: string | null;
  isWatchlisted: boolean;
  onToggleWatchlist: (code: string) => void;
  onClose: () => void;
}

function rateColor(rate: number) {
  if (rate > 0) return "text-[#F04452]";
  if (rate < 0) return "text-[#3182F6]";
  return "text-slate-400";
}

function parsePlainNum(str: string): number {
  const n = Number((str || "").replace(/,/g, "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function InteractiveLineChart({
  points,
  isPositive,
}: {
  points: ChartPoint[];
  isPositive: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!points || points.length < 2) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400">
        차트 데이터를 불러올 수 없습니다.
      </div>
    );
  }

  const w = 460;
  const h = 168;
  const padX = 8;
  const padY = 18;
  const prices = points.map((p) => p.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const color = isPositive ? "#F04452" : "#3182F6";

  const coords = points.map((p, i) => ({
    x: padX + (i / (points.length - 1)) * (w - padX * 2),
    y: h - padY - ((p.price - min) / span) * (h - padY * 2),
    point: p,
  }));

  const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area = `${coords[0].x.toFixed(1)},${h - padY} ${poly} ${coords[coords.length - 1].x.toFixed(1)},${h - padY}`;
  const active = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="relative">
      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1 tabular">
        <span>{active.point.time}</span>
        <span className="font-bold text-slate-900 dark:text-white">
          {active.point.price.toLocaleString("ko-KR")}원
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-40 select-none"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / rect.width;
          const idx = Math.max(
            0,
            Math.min(points.length - 1, Math.round(relX * (points.length - 1)))
          );
          setHoverIdx(idx);
        }}
      >
        <defs>
          <linearGradient id="stockAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1={padX}
          y1={h / 2}
          x2={w - padX}
          y2={h / 2}
          stroke="currentColor"
          strokeOpacity="0.1"
          strokeDasharray="3 3"
        />
        <polygon points={area} fill="url(#stockAreaGrad)" />
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={poly}
        />
        {hoverIdx !== null && (
          <line
            x1={active.x}
            y1={padY}
            x2={active.x}
            y2={h - padY}
            stroke={color}
            strokeOpacity="0.35"
            strokeDasharray="2 2"
          />
        )}
        <circle cx={active.x} cy={active.y} r="4.5" fill={color} />
        <text x={padX} y={12} fill="currentColor" opacity="0.45" fontSize="10.5">
          최고 {max.toLocaleString("ko-KR")}
        </text>
        <text x={padX} y={h - 3} fill="currentColor" opacity="0.45" fontSize="10.5">
          최저 {min.toLocaleString("ko-KR")}
        </text>
      </svg>
    </div>
  );
}

export default function StockDetailDrawer({
  code,
  isWatchlisted,
  onToggleWatchlist,
  onClose,
}: StockDetailDrawerProps) {
  const [detail, setDetail] = useState<StockDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<ChartRange>("1D");
  const [activeTab, setActiveTab] = useState<"overview" | "news">("overview");

  useEffect(() => {
    if (!code) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    async function load(silent = false) {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await fetch(`/api/domestic/stock/${code}?range=${range}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("종목 정보를 불러오지 못했습니다.");
        const json = (await res.json()) as StockDetailResponse;
        if (!cancelled) {
          setDetail(json);
          setLoading(false);
        }
      } catch (e) {
        if (!cancelled && !silent) {
          setError(e instanceof Error ? e.message : "오류가 발생했습니다.");
          setLoading(false);
        }
      }
    }

    load(false);
    // Keep live price synced every 5s while drawer is open
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        load(true);
      }
    }, 5000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [code, range]);

  useEffect(() => {
    if (code) {
      setActiveTab("overview");
      setRange("1D");
    }
  }, [code]);

  if (!code) return null;

  const low52 = detail ? parsePlainNum(detail.metrics.low52w) : 0;
  const high52 = detail ? parsePlainNum(detail.metrics.high52w) : 0;
  const pct52 =
    detail && high52 > low52
      ? Math.max(4, Math.min(96, ((detail.price - low52) / (high52 - low52)) * 100))
      : 50;

  return (
    <aside
      className="fixed top-0 right-0 bottom-0 z-50 w-full sm:w-[500px] lg:w-[540px] bg-white dark:bg-[#141821] border-l border-slate-200 dark:border-[#232A37] shadow-2xl flex flex-col"
      role="dialog"
      aria-modal="true"
    >
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-[#232A37] flex items-start justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-[#222938] text-slate-600 dark:text-slate-300">
              {detail?.market || "KRX"}
            </span>
            <span className="text-xs text-slate-400 tabular">{code}</span>
            {detail?.marketStatus && (
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  detail.marketStatus === "OPEN"
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "bg-slate-200 dark:bg-[#232A37] text-slate-500 dark:text-slate-400"
                }`}
              >
                {detail.marketStatus === "OPEN" ? "실시간" : "장 마감"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 mt-1.5">
            <h3 className="text-2xl font-extrabold tracking-tight truncate">
              {detail?.name || "불러오는 중..."}
            </h3>
            <button
              onClick={() => onToggleWatchlist(code)}
              className={`p-1 rounded-lg transition ${
                isWatchlisted
                  ? "text-amber-400"
                  : "text-slate-400 hover:text-amber-400"
              }`}
              title="관심종목"
            >
              <Star className="w-5 h-5" fill={isWatchlisted ? "currentColor" : "none"} />
            </button>
          </div>

          {detail && (
            <div className="flex items-baseline gap-3 mt-2 tabular">
              <span className="text-2xl font-extrabold">
                {detail.price.toLocaleString("ko-KR")}원
              </span>
              <span className={`text-base font-bold ${rateColor(detail.changeRate)}`}>
                {detail.changeAmt > 0 ? "▲ " : detail.changeAmt < 0 ? "▼ " : ""}
                {Math.abs(detail.changeAmt).toLocaleString("ko-KR")} (
                {detail.changeRate > 0 ? "+" : ""}
                {detail.changeRate.toFixed(2)}%)
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {detail?.naverUrl && (
            <a
              href={detail.naverUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 hover:bg-slate-200 dark:bg-[#1E2431] dark:hover:bg-[#2A3242] text-slate-600 dark:text-slate-300 transition"
              title="네이버 증권에서 열기"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 hover:bg-slate-200 dark:bg-[#1E2431] dark:hover:bg-[#2A3242] text-slate-600 dark:text-slate-300 transition"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="px-5 sm:px-6 pt-3 border-b border-slate-200 dark:border-[#232A37] flex gap-6 text-sm shrink-0">
        <button
          onClick={() => setActiveTab("overview")}
          className={`pb-3 font-bold border-b-2 transition ${
            activeTab === "overview"
              ? "border-slate-900 dark:border-white text-slate-900 dark:text-white"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          현황 · 차트 · 수급
        </button>
        <button
          onClick={() => setActiveTab("news")}
          className={`pb-3 font-bold border-b-2 transition flex items-center gap-1.5 ${
            activeTab === "news"
              ? "border-slate-900 dark:border-white text-slate-900 dark:text-white"
              : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          <span>종목 이슈 · 최신 뉴스</span>
          {detail && detail.news.length > 0 && (
            <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              {detail.news.length}
            </span>
          )}
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 sm:p-6">
        {loading && !detail ? (
          <div className="space-y-4 animate-pulse">
            <div className="h-20 rounded-2xl bg-slate-200 dark:bg-[#1E2431]" />
            <div className="h-44 rounded-2xl bg-slate-200 dark:bg-[#1E2431]" />
            <div className="grid grid-cols-4 gap-2.5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-14 rounded-xl bg-slate-200 dark:bg-[#1E2431]" />
              ))}
            </div>
          </div>
        ) : error && !detail ? (
          <div className="py-12 text-center text-sm text-rose-500">{error}</div>
        ) : detail ? (
          activeTab === "overview" ? (
            <div className="space-y-5">
              {/* Quick Issue Callout */}
              <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    핵심 이슈 · 수급 한눈에
                  </span>
                  <button
                    onClick={() => setActiveTab("news")}
                    className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    뉴스 전체보기 ›
                  </button>
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                  {detail.issueSummary}
                </p>
              </div>

              {/* Chart */}
              <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1218] border border-slate-200/80 dark:border-[#232A37] p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-bold">주가 차트</span>
                  <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-[#1B202C] p-0.5 text-xs">
                    {(["1D", "1M", "3M"] as ChartRange[]).map((r) => (
                      <button
                        key={r}
                        onClick={() => setRange(r)}
                        className={`px-2.5 py-1 rounded-md font-bold transition ${
                          range === r
                            ? "bg-white dark:bg-[#2A3242] text-slate-900 dark:text-white shadow-sm"
                            : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                        }`}
                      >
                        {r === "1D" ? "당일" : r === "1M" ? "1개월" : "3개월"}
                      </button>
                    ))}
                  </div>
                </div>
                <InteractiveLineChart
                  points={detail.chart}
                  isPositive={detail.changeRate >= 0}
                />
              </div>

              {/* Key Status Grid */}
              <div>
                <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
                  시세 · 투자 지표
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular text-sm">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1B202B]">
                    <div className="text-xs text-slate-400">시가</div>
                    <div className="font-bold mt-0.5">{detail.metrics.open}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1B202B]">
                    <div className="text-xs text-slate-400">고가</div>
                    <div className="font-bold mt-0.5 text-[#F04452]">{detail.metrics.high}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1B202B]">
                    <div className="text-xs text-slate-400">저가</div>
                    <div className="font-bold mt-0.5 text-[#3182F6]">{detail.metrics.low}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1B202B]">
                    <div className="text-xs text-slate-400">거래대금</div>
                    <div className="font-bold mt-0.5 truncate">{detail.metrics.tradingValue}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1B202B]">
                    <div className="text-xs text-slate-400">시가총액</div>
                    <div className="font-bold mt-0.5 truncate">{detail.metrics.marketCap}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1B202B]">
                    <div className="text-xs text-slate-400">외인소진율</div>
                    <div className="font-bold mt-0.5">{detail.metrics.foreignRate}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1B202B]">
                    <div className="text-xs text-slate-400">PER</div>
                    <div className="font-bold mt-0.5">{detail.metrics.per}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1B202B]">
                    <div className="text-xs text-slate-400">PBR</div>
                    <div className="font-bold mt-0.5">{detail.metrics.pbr}</div>
                  </div>
                </div>

                {/* 52-Week Range Bar */}
                <div className="mt-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#1B202B]">
                  <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-2 tabular">
                    <span>
                      52주 최저{" "}
                      <b className="text-slate-800 dark:text-slate-100">
                        {detail.metrics.low52w}
                      </b>
                    </span>
                    {detail.consensus && (
                      <span>
                        증권가 목표가{" "}
                        <b className="text-indigo-600 dark:text-indigo-400">
                          {detail.consensus.targetPrice}원
                        </b>
                      </span>
                    )}
                    <span>
                      52주 최고{" "}
                      <b className="text-slate-800 dark:text-slate-100">
                        {detail.metrics.high52w}
                      </b>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-[#2A3242] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#3182F6] to-[#F04452]"
                      style={{ width: `${pct52}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Investor Flow Table */}
              {detail.investorTrends.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
                    최근 투자자별 순매수 (주)
                  </h4>
                  <div className="rounded-2xl overflow-hidden border border-slate-200/80 dark:border-[#232A37]">
                    <table className="w-full text-xs tabular">
                      <thead>
                        <tr className="bg-slate-50 dark:bg-[#1B202B] text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-[#232A37]">
                          <th className="py-2.5 px-3 text-left font-semibold">일자</th>
                          <th className="py-2.5 px-3 text-right font-semibold">외국인</th>
                          <th className="py-2.5 px-3 text-right font-semibold">기관</th>
                          <th className="py-2.5 px-3 text-right font-semibold">개인</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#202634]">
                        {detail.investorTrends.map((t, i) => (
                          <tr key={i}>
                            <td className="py-2.5 px-3 font-medium text-slate-600 dark:text-slate-300">
                              {t.date}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-bold ${
                                t.foreignBuy.startsWith("+")
                                  ? "text-[#F04452]"
                                  : t.foreignBuy.startsWith("-")
                                  ? "text-[#3182F6]"
                                  : "text-slate-400"
                              }`}
                            >
                              {t.foreignBuy}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-bold ${
                                t.organBuy.startsWith("+")
                                  ? "text-[#F04452]"
                                  : t.organBuy.startsWith("-")
                                  ? "text-[#3182F6]"
                                  : "text-slate-400"
                              }`}
                            >
                              {t.organBuy}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-bold ${
                                t.retailBuy.startsWith("+")
                                  ? "text-[#F04452]"
                                  : t.retailBuy.startsWith("-")
                                  ? "text-[#3182F6]"
                                  : "text-slate-400"
                              }`}
                            >
                              {t.retailBuy}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Stock News List */}
              <div className="space-y-2.5">
                {detail.news.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-400">
                    최근 등록된 종목 뉴스가 없습니다.
                  </div>
                ) : (
                  detail.news.map((n) => (
                    <a
                      key={n.id}
                      href={n.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block p-4 rounded-2xl bg-slate-50 dark:bg-[#1B202B] hover:bg-slate-100 dark:hover:bg-[#232A38] transition"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                          {n.source}
                        </span>
                        <span className="text-xs text-slate-400">{n.datetime}</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug flex items-start justify-between gap-2">
                        <span>{n.title}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-1" />
                      </div>
                      {n.summary && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed line-clamp-2">
                          {n.summary}
                        </p>
                      )}
                    </a>
                  ))
                )}
              </div>

              {/* Securities Firm Research Reports */}
              {detail.researches.length > 0 && (
                <div className="pt-2">
                  <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2.5">
                    최근 증권사 리포트
                  </h4>
                  <div className="space-y-2">
                    {detail.researches.map((r, i) => (
                      <a
                        key={i}
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#1B202B] hover:bg-slate-100 dark:hover:bg-[#232A38] transition"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {r.title}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {r.broker} · {r.date}
                          </div>
                        </div>
                        {r.targetPrice && (
                          <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 shrink-0 tabular">
                            목표 {r.targetPrice}
                          </span>
                        )}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        ) : null}
      </div>
    </aside>
  );
}
