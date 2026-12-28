import { NewsHeadline } from "@/types/market";
import { fetchText } from "./cache";

const THEME_STOCK_MAP: {
  tag: string;
  keywords: string[];
  stocks: { code: string; name: string }[];
}[] = [
  {
    tag: "반도체",
    keywords: ["반도체", "HBM", "엔비디아", "마이크론", "삼성전자", "하이닉스", "메모리", "AI칩", "파운드리"],
    stocks: [
      { code: "005930", name: "삼성전자" },
      { code: "000660", name: "SK하이닉스" },
      { code: "042700", name: "한미반도체" },
    ],
  },
  {
    tag: "2차전지",
    keywords: ["2차전지", "이차전지", "배터리", "전기차", "테슬라", "리튬", "양극재", "에코프로", "LG에너지"],
    stocks: [
      { code: "373220", name: "LG에너지솔루션" },
      { code: "247540", name: "에코프로비엠" },
      { code: "006400", name: "삼성SDI" },
    ],
  },
  {
    tag: "바이오",
    keywords: ["바이오", "제약", "신약", "FDA", "임상", "알테오젠", "셀트리온", "비만치료제", "헬스케어"],
    stocks: [
      { code: "196170", name: "알테오젠" },
      { code: "068270", name: "셀트리온" },
      { code: "207940", name: "삼성바이오로직스" },
    ],
  },
  {
    tag: "자동차",
    keywords: ["자동차", "현대차", "기아", "자율주행", "하이브리드", "관세"],
    stocks: [
      { code: "005380", name: "현대차" },
      { code: "000270", name: "기아" },
    ],
  },
  {
    tag: "금융·밸류업",
    keywords: ["금리", "은행", "금융", "밸류업", "배당", "연준", "FOMC", "한은", "금통위"],
    stocks: [
      { code: "105560", name: "KB금융" },
      { code: "055550", name: "신한지주" },
    ],
  },
  {
    tag: "방산·조선",
    keywords: ["방산", "조선", "LNG", "함정", "수주", "한화", "HD현대"],
    stocks: [
      { code: "012450", name: "한화에어로스페이스" },
      { code: "329180", name: "HD현대중공업" },
    ],
  },
  {
    tag: "전력·원전",
    keywords: ["전력", "원전", "변압기", "SMR", "데이터센터", "에너지"],
    stocks: [
      { code: "267260", name: "HD현대일렉트릭" },
      { code: "034020", name: "두산에너빌리티" },
    ],
  },
  {
    tag: "AI·플랫폼",
    keywords: ["AI", "인공지능", "네이버", "카카오", "빅테크", "애플", "구글", "메타", "로봇"],
    stocks: [
      { code: "035420", name: "NAVER" },
      { code: "035720", name: "카카오" },
      { code: "277810", name: "레인보우로보틱스" },
    ],
  },
];

export function matchThemeAndStocks(text: string): {
  tag: string;
  relatedStocks: { code: string; name: string }[];
} {
  for (const item of THEME_STOCK_MAP) {
    if (item.keywords.some((kw) => text.toLowerCase().includes(kw.toLowerCase()))) {
      return { tag: item.tag, relatedStocks: item.stocks };
    }
  }
  return {
    tag: "증시이슈",
    relatedStocks: [
      { code: "005930", name: "삼성전자" },
      { code: "000660", name: "SK하이닉스" },
    ],
  };
}

export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatRelativeKo(dateStr: string): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  const diffMs = Date.now() - parsed.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "방금 전";
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days <= 7) return `${days}일 전`;
  return `${parsed.getMonth() + 1}.${parsed.getDate()}`;
}

export function formatNaverDatetime(dt: string): string {
  // Format: YYYYMMDDHHmm or YYYYMMDDHHmmss
  if (!dt || dt.length < 12) return dt || "";
  const y = Number(dt.slice(0, 4));
  const m = Number(dt.slice(4, 6)) - 1;
  const d = Number(dt.slice(6, 8));
  const hh = Number(dt.slice(8, 10));
  const mm = Number(dt.slice(10, 12));
  const date = new Date(y, m, d, hh, mm);
  return formatRelativeKo(date.toISOString());
}

export async function fetchGoogleNewsRss(query: string, limit = 8): Promise<NewsHeadline[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=ko&gl=KR&ceid=KR:ko`;
  const xml = await fetchText(url, 6000);
  const items: NewsHeadline[] = [];
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

  for (const raw of itemMatches) {
    if (items.length >= limit) break;
    const titleRaw = raw.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "";
    const linkRaw = raw.match(/<link>([\s\S]*?)<\/link>/)?.[1] || "";
    const pubRaw = raw.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] || "";
    const sourceRaw = raw.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] || "";

    let title = decodeHtmlEntities(titleRaw);
    const source = decodeHtmlEntities(sourceRaw) || "뉴스";
    // Google News appends " - 언론사" at end of title
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(` - ${source}`).length).trim();
    }
    if (!title) continue;

    const { tag, relatedStocks } = matchThemeAndStocks(title);
    items.push({
      title,
      source,
      publishedAt: formatRelativeKo(pubRaw),
      url: decodeHtmlEntities(linkRaw),
      tag,
      relatedStocks,
    });
  }

  return items;
}
