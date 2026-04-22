import type { Video } from '../types/video';

export interface ThumbRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const BASE_THUMB_H = 56;
const THUMB_GAP = 8;
const CITY_GAP = 16;
const COUNTRY_GAP_Y = 28;
const COUNTRY_LABEL_H = 20;
const CITY_LABEL_H = 14;
const CONTAINER_PAD = 18;

export interface CountryCityGroup {
  country: string;
  cities: Array<{
    city: string;
    videos: Video[];
  }>;
}

function getAspectRatioValue(video: Video): number {
  if (video.aspectRatio === '16:9') return 16 / 9;
  if (video.aspectRatio === '5:4') return 5 / 4;
  if (video.aspectRatio === '4:5') return 4 / 5;
  return 9 / 16;
}

function thumbSizeForVideo(video: Video): { w: number; h: number } {
  const ar = getAspectRatioValue(video);
  const h = BASE_THUMB_H;
  return { w: Math.min(140, Math.max(36, h * ar)), h };
}

/**
 * Groups by country (sorted; unknown last), then by city (sorted; "Unspecified city" for missing).
 */
export function groupVideosByCountryThenCity(videos: Video[]): CountryCityGroup[] {
  const byCountry = new Map<string, Map<string, Video[]>>();

  const sorted = [...videos].sort((a, b) => {
    const ao = a.sortOrder ?? Number.POSITIVE_INFINITY;
    const bo = b.sortOrder ?? Number.POSITIVE_INFINITY;
    if (ao !== bo) return ao - bo;
    return a.title.localeCompare(b.title);
  });

  for (const v of sorted) {
    const countryRaw = (v.country ?? v.location?.country ?? '').trim();
    const country = countryRaw || 'Unknown location';
    const cityRaw = (v.city ?? '').trim();
    const city = cityRaw || 'Unspecified city';

    if (!byCountry.has(country)) byCountry.set(country, new Map());
    const byCity = byCountry.get(country)!;
    if (!byCity.has(city)) byCity.set(city, []);
    byCity.get(city)!.push(v);
  }

  const countryKeys = Array.from(byCountry.keys()).sort((a, b) => {
    const ua = a === 'Unknown location' ? 1 : 0;
    const ub = b === 'Unknown location' ? 1 : 0;
    if (ua !== ub) return ua - ub;
    return a.localeCompare(b);
  });

  return countryKeys.map((country) => {
    const cityMap = byCountry.get(country)!;
    const cityKeys = Array.from(cityMap.keys()).sort((a, b) => {
      const ua = a === 'Unspecified city' ? 1 : 0;
      const ub = b === 'Unspecified city' ? 1 : 0;
      if (ua !== ub) return ua - ub;
      return a.localeCompare(b);
    });
    return {
      country,
      cities: cityKeys.map((city) => ({
        city,
        videos: cityMap.get(city)!,
      })),
    };
  });
}

export interface ClusteredLayoutResult {
  /** Positions relative to top-left of scrollable content (0,0). */
  thumbs: Record<string, ThumbRect>;
  /** Total scrollable content size */
  contentWidth: number;
  contentHeight: number;
  countryBlocks: Array<{
    country: string;
    labelLeft: number;
    labelTop: number;
    width: number;
  }>;
}

/**
 * One row per country; cities as horizontal groups within the row.
 * Content grows vertically with one block per country.
 */
export function computeClusteredTopViewLayout(videos: Video[]): ClusteredLayoutResult {
  const groups = groupVideosByCountryThenCity(videos);

  const thumbs: Record<string, ThumbRect> = {};
  const countryBlocks: ClusteredLayoutResult['countryBlocks'] = [];

  let cursorY = CONTAINER_PAD;
  let maxRowInnerW = 0;

  for (const g of groups) {
    const cities: Array<{
      city: string;
      cityW: number;
      cityH: number;
      items: Array<{ video: Video; w: number; h: number; x: number }>;
    }> = [];

    for (const c of g.cities) {
      let x = 0;
      const items: Array<{ video: Video; w: number; h: number; x: number }> = [];
      for (const video of c.videos) {
        const { w, h } = thumbSizeForVideo(video);
        items.push({ video, w, h, x });
        x += w + THUMB_GAP;
      }
      const cityW = items.length === 0 ? 0 : x - THUMB_GAP;
      const maxThumbH = items.length ? Math.max(...items.map((i) => i.h)) : 0;
      const cityH = CITY_LABEL_H + 6 + maxThumbH;
      cities.push({ city: c.city, cityW, cityH, items });
    }

    const rowW =
      cities.reduce((s, c) => s + c.cityW, 0) + Math.max(0, cities.length - 1) * CITY_GAP;
    const countryH = COUNTRY_LABEL_H + 10 + Math.max(...cities.map((c) => c.cityH), 0);

    const blockLeft = CONTAINER_PAD;
    const blockTop = cursorY;

    maxRowInnerW = Math.max(maxRowInnerW, rowW);

    countryBlocks.push({
      country: g.country,
      labelLeft: blockLeft,
      labelTop: blockTop,
      width: rowW,
    });

    let cityX = blockLeft;
    const cityRowTop = blockTop + COUNTRY_LABEL_H + 8;

    for (const city of cities) {
      const thumbTop = cityRowTop + CITY_LABEL_H + 6;
      for (const it of city.items) {
        thumbs[it.video.id] = {
          left: cityX + it.x,
          top: thumbTop,
          width: it.w,
          height: it.h,
        };
      }
      cityX += city.cityW + CITY_GAP;
    }

    cursorY += countryH + COUNTRY_GAP_Y;
  }

  const contentWidth = CONTAINER_PAD * 2 + maxRowInnerW;
  const contentHeight = cursorY + CONTAINER_PAD;

  return {
    thumbs,
    contentWidth,
    contentHeight,
    countryBlocks,
  };
}
