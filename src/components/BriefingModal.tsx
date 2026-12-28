"use client";

import { useState } from "react";
import { ExternalLink, X } from "lucide-react";
import {
  InvestorBuyResponse,
  MarketType,
  UsMarketResponse,
  WeeklyIssuesResponse,
} from "@/types/market";

export type BriefingTab = "us" | "weekly" | "foreign" | "institution";

interface BriefingModalProps {
  openTab: BriefingTab | null;
  onSwitchTab: (tab: BriefingTab) => void;
  onClose: () => void;
  usData: UsMarketResponse | null;
  weeklyData: WeeklyIssuesResponse | null;
  investorData: InvestorBuyResponse | null;
  onJumpToStock: (code: string) => void;
}

function rateColor(rate: number) {
  if (rate > 0) return "text-[#F04452]";
  if (rate < 0) return "text-[#3182F6]";
  return "text-slate-400";
}

function ratePill(rate: number) {
  if (rate > 0) return "bg-[#F04452]/12 text-[#F04452]";
  if (rate < 0) return "bg-[#3182F6]/12 text-[#3182F6]";
  return "bg-slate-200 dark:bg-slate-700 text-slate-500";
}

export default function BriefingModal({
  openTab,
  onSwitchTab,
  onClose,
  usData,
  weeklyData,
  investorData,
  onJumpToStock,
}: BriefingModalProps) {
  const [invMarket, setInvMarket] = useState<MarketType>("KOSPI");

  if (!openTab) return null;

  const isInvestorTab = openTab === "foreign" || openTab === "institution";
  const investorList =
    openTab === "foreign"
      ? investorData?.foreign[invMarket] || []
      : openTab === "institution"
      ? investorData?.institution[invMarket] || []
      : [];

  return (
    <div
      className="fixed inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 top-1/2 -translate-y-1/2 z-50 w-auto sm:w-[780px] max-h-[86vh] bg-white dark:bg-[#141821] rounded-3xl border border-slate-200 dark:border-[#262E3D] shadow-2xl flex flex-col"
      role="dialog"
      aria-modal="true"
    >
      {/* Header with 4-Tab Switcher */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[#232A37] flex items-center justify-between gap-2 shrink-0">
        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-[#1D2330] p-1 overflow-x-auto no-scrollbar">
          <button
            onClick={() => onSwitchTab("foreign")}
            className={`px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold shrink-0 transition ${
              openTab === "foreign"
                ? "bg-white dark:bg-[#2A3242] text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            🌍 외국인 순매수
          </button>
          <button
            onClick={() => onSwitchTab("institution")}
            className={`px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold shrink-0 transition ${
              openTab === "institution"
                ? "bg-white dark:bg-[#2A3242] text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            🏛️ 기관 순매수
          </button>
          <button
            onClick={() => onSwitchTab("us")}
            className={`px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold shrink-0 transition ${
              openTab === "us"
                ? "bg-white dark:bg-[#2A3242] text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            🇺🇸 미국 증시
          </button>
          <button
            onClick={() => onSwitchTab("weekly")}
            className={`px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold shrink-0 transition ${
              openTab === "weekly"
                ? "bg-white dark:bg-[#2A3242] text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            📅 주간 이슈
          </button>
        </div>
        <button
          onClick={onClose}
          className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 hover:bg-slate-200 dark:bg-[#1E2431] dark:hover:bg-[#2A3242] text-slate-600 dark:text-slate-300 shrink-0 transition"
          aria-label="닫기"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-5 sm:p-6">
        {/* FOREIGN / INSTITUTION NET BUY PANEL */}
        {isInvestorTab && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold">
                  {openTab === "foreign"
                    ? "외국인이 가장 많이 사는 종목 Top 20"
                    : "기관이 가장 많이 사는 종목 Top 20"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  당일 순매수 금액 기준 · ETF·ETN·선물 제외 순수 주식 · 종목 클릭 시 상세 확인
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-[#1D2330] p-1 text-xs font-bold">
                <button
                  onClick={() => setInvMarket("KOSPI")}
                  className={`px-3.5 py-1.5 rounded-lg transition ${
                    invMarket === "KOSPI"
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  코스피
                </button>
                <button
                  onClick={() => setInvMarket("KOSDAQ")}
                  className={`px-3.5 py-1.5 rounded-lg transition ${
                    invMarket === "KOSDAQ"
                      ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  코스닥
                </button>
              </div>
            </div>

            {!investorData ? (
              <div className="py-12 text-center text-sm text-slate-400">
                수급 데이터를 불러오는 중입니다...
              </div>
            ) : investorList.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                현재 집계된 순매수 종목이 없습니다.
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200/80 dark:border-[#232A37] overflow-hidden">
                <table className="w-full text-left border-collapse tabular">
                  <thead>
                    <tr className="text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#11151C] border-b border-slate-200/80 dark:border-[#232A37]">
                      <th className="py-3 pl-4 pr-2 w-12 text-center">순위</th>
                      <th className="py-3 px-2">종목명</th>
                      <th className="py-3 px-3 text-right">순매수 금액</th>
                      <th className="py-3 px-3 text-right hidden sm:table-cell">순매수량</th>
                      <th className="py-3 px-3 text-right">현재가</th>
                      <th className="py-3 pl-2 pr-4 text-right">등락률</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1F2532] text-sm">
                    {investorList.map((item) => (
                      <tr
                        key={item.code}
                        onClick={() => onJumpToStock(item.code)}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#1B212D] transition-colors"
                      >
                        <td className="py-3.5 pl-4 pr-2 text-center font-extrabold text-xs text-slate-500 dark:text-slate-400">
                          {item.rank}
                        </td>
                        <td className="py-3.5 px-2">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-400">{item.code}</div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-extrabold text-[#F04452]">
                          {item.netBuyAmountText}
                        </td>
                        <td className="py-3.5 px-3 text-right hidden sm:table-cell text-xs text-slate-500 dark:text-slate-400">
                          {item.netBuyVolume.toLocaleString("ko-KR")}주
                        </td>
                        <td className="py-3.5 px-3 text-right font-semibold text-slate-900 dark:text-white">
                          {item.price.toLocaleString("ko-KR")}원
                        </td>
                        <td className="py-3.5 pl-2 pr-4 text-right">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-xs font-bold ${ratePill(
                              item.changeRate
                            )}`}
                          >
                            {item.changeRate > 0 ? "+" : ""}
                            {item.changeRate.toFixed(2)}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* US MARKET PANEL */}
        {openTab === "us" && (
          <div className="space-y-5">
            {!usData ? (
              <div className="py-12 text-center text-sm text-slate-400">
                미국 증시 데이터를 불러오는 중입니다...
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold">전날 미국 증시 마감 현황</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {usData.marketDate} 마감 기준 · 실시간 지표 및 뉴스 큐레이션 요약
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold px-3 py-1 rounded-full ${
                      usData.sentimentTone === "up"
                        ? "bg-[#F04452]/12 text-[#F04452]"
                        : usData.sentimentTone === "down"
                        ? "bg-[#3182F6]/12 text-[#3182F6]"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {usData.sentimentLabel}
                  </span>
                </div>

                {/* 4 Major US Index Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular">
                  {usData.indices.map((idx) => (
                    <div
                      key={idx.symbol}
                      className={`rounded-2xl p-4 border ${
                        idx.highlight
                          ? "bg-[#F04452]/6 dark:bg-[#F04452]/10 border-[#F04452]/25"
                          : "bg-slate-50 dark:bg-[#1B202B] border-slate-200/70 dark:border-[#262E3D]"
                      }`}
                    >
                      <div
                        className={`text-xs font-semibold ${
                          idx.highlight
                            ? "text-[#F04452]"
                            : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {idx.name}
                      </div>
                      <div className="text-lg font-extrabold mt-1">{idx.price}</div>
                      <div className={`text-sm font-bold mt-0.5 ${rateColor(idx.changeRate)}`}>
                        {idx.changeRate > 0 ? "▲ +" : idx.changeRate < 0 ? "▼ " : ""}
                        {idx.changeRate.toFixed(2)}%
                      </div>
                    </div>
                  ))}
                </div>

                {/* Macro & Big Tech Strips */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-2 text-xs tabular">
                    {usData.macro.map((m) => (
                      <span
                        key={m.symbol}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#1B202B] text-slate-700 dark:text-slate-200"
                      >
                        {m.name}{" "}
                        <b className="text-slate-900 dark:text-white">{m.price}</b>{" "}
                        <b className={rateColor(m.changeRate)}>
                          ({m.changeRate > 0 ? "+" : ""}
                          {m.changeRate.toFixed(2)}%)
                        </b>
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs tabular">
                    {usData.bigTech.map((t) => (
                      <span
                        key={t.symbol}
                        className={`px-2.5 py-1.5 rounded-xl font-semibold ${ratePill(
                          t.changeRate
                        )}`}
                      >
                        {t.symbol} {t.changeRate > 0 ? "+" : ""}
                        {t.changeRate.toFixed(2)}%
                      </span>
                    ))}
                  </div>
                </div>

                {/* Structured 3-Line Summary */}
                <div className="rounded-2xl bg-slate-50 dark:bg-[#10131A] border border-slate-200/80 dark:border-[#232A37] p-5 space-y-3">
                  <div className="text-sm font-bold">전날 미국장 핵심 요약</div>
                  <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {usData.summaryLines.map((line, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span
                          className={`font-extrabold ${
                            line.tone === "up"
                              ? "text-[#F04452]"
                              : line.tone === "down"
                              ? "text-[#3182F6]"
                              : "text-emerald-500"
                          }`}
                        >
                          {i + 1}.
                        </span>
                        <span>
                          <b className="text-slate-900 dark:text-white">{line.label}:</b>{" "}
                          {line.text}
                          {line.relatedStocks && line.relatedStocks.length > 0 && (
                            <span className="inline-flex flex-wrap gap-1.5 ml-1.5 mt-1">
                              {line.relatedStocks.map((st) => (
                                <button
                                  key={st.code}
                                  onClick={() => onJumpToStock(st.code)}
                                  className="px-2 py-0.5 rounded-md bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:bg-indigo-500/20 transition"
                                >
                                  {st.name}
                                </button>
                              ))}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Curated US Closing Headlines */}
                {usData.headlines.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      미국 증시 마감 관련 주요 뉴스
                    </div>
                    {usData.headlines.map((h, i) => (
                      <a
                        key={i}
                        href={h.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#1B202B] hover:bg-slate-100 dark:hover:bg-[#232A38] transition"
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                            {h.title}
                          </div>
                          <div className="text-xs text-slate-400 mt-1">
                            {h.source} · {h.publishedAt}
                          </div>
                        </div>
                        <ExternalLink className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* WEEKLY ISSUES PANEL */}
        {openTab === "weekly" && (
          <div className="space-y-6">
            {!weeklyData ? (
              <div className="py-12 text-center text-sm text-slate-400">
                이번주 주요 이슈와 일정을 불러오는 중입니다...
              </div>
            ) : (
              <>
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-base font-extrabold">이번주 주요 증시 일정 · 체크포인트</h2>
                    <span className="text-xs text-slate-400">{weeklyData.weekLabel}</span>
                  </div>
                  <div className="space-y-2.5">
                    {weeklyData.scheduleEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-[#1B202B] border border-slate-200/70 dark:border-[#262E3D]"
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {ev.flag} {ev.source}
                            </span>
                            <span className="text-slate-400">{ev.dateLabel}</span>
                          </div>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              ev.impact === "높음"
                                ? "bg-[#F04452]/15 text-[#F04452]"
                                : ev.impact === "중요"
                                ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                                : "bg-slate-200 dark:bg-[#262E3D] text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {ev.impact}
                          </span>
                        </div>
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-bold text-slate-900 dark:text-white hover:underline leading-snug inline-flex items-center gap-1"
                        >
                          <span>{ev.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </a>
                        {ev.relatedStocks.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-slate-400">관련 종목:</span>
                            {ev.relatedStocks.map((st) => (
                              <button
                                key={st.code}
                                onClick={() => onJumpToStock(st.code)}
                                className="text-xs px-2 py-0.5 rounded-md bg-indigo-500/12 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 font-semibold transition"
                              >
                                {st.name}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h2 className="text-base font-extrabold mb-3">실시간 국내 증시 핵심 이슈</h2>
                  <div className="space-y-2.5">
                    {weeklyData.hotIssues.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-[#1B202B] border border-slate-200/70 dark:border-[#262E3D]"
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                            #{item.tag || "증시이슈"}
                          </span>
                          <span className="text-xs text-slate-400">
                            {item.source} · {item.publishedAt}
                          </span>
                        </div>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-bold text-slate-900 dark:text-white hover:underline leading-snug inline-flex items-center gap-1"
                        >
                          <span>{item.title}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </a>
                        {item.summary && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                            {item.summary}
                          </p>
                        )}
                        {item.relatedStocks && item.relatedStocks.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            {item.relatedStocks.map((st) => (
                              <button
                                key={st.code}
                                onClick={() => onJumpToStock(st.code)}
                                className="text-xs px-2.5 py-1 rounded-lg bg-white dark:bg-[#141821] border border-slate-200 dark:border-[#2E3646] hover:border-[#F04452] font-semibold transition"
                              >
                                {st.name} 상세 ›
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
