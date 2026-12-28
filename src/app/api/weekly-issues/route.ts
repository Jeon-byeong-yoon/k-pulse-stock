import { NextResponse } from "next/server";
import { fetchJson, getOrSetCache } from "@/lib/cache";
import {
  decodeHtmlEntities,
  fetchGoogleNewsRss,
  formatNaverDatetime,
  matchThemeAndStocks,
} from "@/lib/rss";
import { NewsHeadline, WeeklyEventItem, WeeklyIssuesResponse } from "@/types/market";

interface NaverNewsListItem {
  tit?: string;
  subcontent?: string;
  ohnm?: string;
  dt?: string;
  oid?: string;
  aid?: string;
}

function getCurrentWeekLabel(): string {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  const fri = new Date(mon);
  fri.setDate(mon.getDate() + 4);
  const fmt = (d: Date) => `${d.getMonth() + 1}.${d.getDate()}`;
  return `${now.getFullYear()}년 ${fmt(mon)} ~ ${fmt(fri)} 주간 브리핑`;
}

function inferFlag(text: string): string {
  if (/미국|연준|FOMC|CPI|PCE|나스닥|뉴욕|파월|트럼프|엔비디아|고용/.test(text)) return "🇺🇸";
  if (/중국|베이징|인민은행/.test(text)) return "🇨🇳";
  if (/일본|BOJ|엔화/.test(text)) return "🇯🇵";
  if (/유럽|ECB/.test(text)) return "🇪🇺";
  return "🇰🇷";
}

function inferImpact(text: string): "높음" | "중요" | "참고" {
  if (/FOMC|금리|CPI|물가|고용|실적|관세|배당락|폐장|개장|수출|반도체|연준/.test(text)) {
    return "높음";
  }
  if (/일정|전망|주목|발표|청약|IPO|공모주|배당/.test(text)) {
    return "중요";
  }
  return "참고";
}

export async function GET() {
  try {
    const payload = await getOrSetCache<WeeklyIssuesResponse>(
      "weekly:issues:briefing",
      180000,
      async () => {
        const [mainNews, rankNews, scheduleRss, issueRss] = await Promise.all([
          fetchJson<NaverNewsListItem[]>(
            "https://m.stock.naver.com/api/news/list?category=mainnews&pageSize=12&page=1"
          ).catch(() => []),
          fetchJson<NaverNewsListItem[]>(
            "https://m.stock.naver.com/api/news/list?category=ranknews&pageSize=10&page=1"
          ).catch(() => []),
          fetchGoogleNewsRss("이번주 증시 일정 경제지표 전망", 8).catch(() => []),
          fetchGoogleNewsRss("코스피 코스닥 특징주 증시 이슈", 8).catch(() => []),
        ]);

        // 1. Weekly Schedule / Events from live weekly schedule RSS + calendar focus
        const scheduleEvents: WeeklyEventItem[] = [];
        const seenSchedule = new Set<string>();

        for (const item of scheduleRss) {
          if (seenSchedule.has(item.title)) continue;
          seenSchedule.add(item.title);
          const matched = matchThemeAndStocks(item.title);
          scheduleEvents.push({
            id: `sched-${scheduleEvents.length}`,
            dateLabel: item.publishedAt,
            flag: inferFlag(item.title),
            title: item.title,
            summary: `${item.source} · 이번주 주요 증시 일정 및 체크포인트`,
            impact: inferImpact(item.title),
            source: item.source,
            url: item.url,
            relatedStocks: matched.relatedStocks,
          });
          if (scheduleEvents.length >= 6) break;
        }

        // 2. Hot Issues (Naver mainnews + ranknews + Google issue RSS, deduplicated)
        const hotIssues: NewsHeadline[] = [];
        const seenTitles = new Set<string>();

        const pushNaverItem = (n: NaverNewsListItem) => {
          const title = decodeHtmlEntities(n.tit || "");
          if (!title || seenTitles.has(title)) return;
          seenTitles.add(title);
          const summary = decodeHtmlEntities(n.subcontent || "").slice(0, 120);
          const { tag, relatedStocks } = matchThemeAndStocks(`${title} ${summary}`);
          const url =
            n.oid && n.aid
              ? `https://n.news.naver.com/mnews/article/${n.oid}/${n.aid}`
              : "https://stock.naver.com/news";
          hotIssues.push({
            title,
            summary,
            source: n.ohnm || "네이버 증권",
            publishedAt: formatNaverDatetime(n.dt || ""),
            url,
            tag,
            relatedStocks,
          });
        };

        for (const n of mainNews) {
          pushNaverItem(n);
          if (hotIssues.length >= 6) break;
        }
        for (const n of rankNews) {
          pushNaverItem(n);
          if (hotIssues.length >= 9) break;
        }
        for (const r of issueRss) {
          if (seenTitles.has(r.title)) continue;
          seenTitles.add(r.title);
          hotIssues.push(r);
          if (hotIssues.length >= 12) break;
        }

        return {
          updatedAt: new Date().toISOString(),
          weekLabel: getCurrentWeekLabel(),
          scheduleEvents,
          hotIssues,
        };
      }
    );

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load weekly issues";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
