import type { Video } from '../types/video';

export interface MediaEngagementEvent {
  type: 'open' | 'close' | 'click';
  videoId: string;
  at: number;
  dwellMs?: number;
}

export interface TasteProfile {
  summary: string;
  engagementSummary: string;
  styleSignals: string[];
  topDwellItems: Array<{ videoId: string; title: string; dwellMs: number }>;
  likedWorkIds: string[];
  dislikedWorkIds: string[];
}

export function buildTasteProfile(events: MediaEngagementEvent[], videos: Video[]): TasteProfile {
  const byId = new Map(videos.map((v) => [v.id, v]));
  const scoreByVideo = new Map<string, number>();
  const dwellByVideo = new Map<string, number>();
  const openCount = new Map<string, number>();
  const revisitCount = new Map<string, number>();
  const countryScore = new Map<string, number>();
  const regionScore = new Map<string, number>();
  const tagScore = new Map<string, number>();
  const moodScore = new Map<string, number>();

  const MOOD_LEXICON: Record<string, string[]> = {
    meditative: ['quiet', 'still', 'solitude', 'reflective', 'mist', 'calm', 'minimal', 'soft'],
    kinetic: ['rush', 'motion', 'urban', 'crowd', 'fast', 'street', 'dynamic'],
    atmospheric: ['atmosphere', 'fog', 'haze', 'light', 'twilight', 'dawn', 'night'],
    intimate: ['close', 'portrait', 'intimate', 'hands', 'face'],
    expansive: ['wide', 'horizon', 'mountain', 'ocean', 'sea', 'sky', 'landscape'],
    natural: ['coast', 'ocean', 'sea', 'mountain', 'forest', 'tree', 'wind', 'field'],
    urban: ['city', 'street', 'tower', 'building', 'neon', 'traffic'],
  };

  for (const e of events) {
    const v = byId.get(e.videoId);
    if (!v) continue;
    if (e.type === 'click') {
      // Click is informative but weaker than dwell and revisits.
      scoreByVideo.set(v.id, (scoreByVideo.get(v.id) ?? 0) + 0.65);
    }
    if (e.type === 'open') {
      const next = (openCount.get(v.id) ?? 0) + 1;
      openCount.set(v.id, next);
      if (next > 1) {
        const revisit = (revisitCount.get(v.id) ?? 0) + 1;
        revisitCount.set(v.id, revisit);
        // Revisits are strong indicators of attraction.
        scoreByVideo.set(v.id, (scoreByVideo.get(v.id) ?? 0) + 2.6);
      }
    }
    if (e.type === 'close' && typeof e.dwellMs === 'number') {
      const prev = dwellByVideo.get(v.id) ?? 0;
      const totalDwell = prev + Math.max(0, e.dwellMs);
      dwellByVideo.set(v.id, totalDwell);
      // Dwell time is the strongest signal.
      const dwellScore = Math.max(0, Math.min(10, e.dwellMs / 5000));
      scoreByVideo.set(v.id, (scoreByVideo.get(v.id) ?? 0) + dwellScore);
    }
  }

  for (const [id, s] of scoreByVideo.entries()) {
    const v = byId.get(id);
    if (!v) continue;
    const loc = (v.country || v.location.country || 'Unknown').trim();
    countryScore.set(loc, (countryScore.get(loc) ?? 0) + s);
    const region = (v.stateOrRegion || v.location.stateOrRegion || '').trim();
    if (region) regionScore.set(region, (regionScore.get(region) ?? 0) + s);
    for (const tag of v.tags ?? []) {
      const k = tag.trim().toLowerCase();
      if (!k) continue;
      tagScore.set(k, (tagScore.get(k) ?? 0) + s);
    }
    const text = `${v.title} ${v.notes ?? ''} ${(v.tags ?? []).join(' ')} ${v.country} ${v.stateOrRegion}`.toLowerCase();
    for (const [mood, words] of Object.entries(MOOD_LEXICON)) {
      if (words.some((w) => text.includes(w))) {
        moodScore.set(mood, (moodScore.get(mood) ?? 0) + s);
      }
    }
  }

  const topCountries = [...countryScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, 1);
  const topRegions = [...regionScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, 1);
  const topTags = [...tagScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const repeatCount = [...revisitCount.values()].reduce((a, b) => a + b, 0);
  const topMoods = [...moodScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const totalDwell = [...dwellByVideo.values()].reduce((a, b) => a + b, 0);
  const longestDwell = Math.max(0, ...dwellByVideo.values(), 0);

  const styleSignals: string[] = [];
  if (topMoods.length > 0) {
    styleSignals.push(...topMoods.map(([m]) => m));
  }
  if (topTags.length > 0) styleSignals.push(...topTags.map(([k]) => k));

  const descriptor = (() => {
    const moodSet = new Set(styleSignals);
    if (moodSet.has('meditative') || moodSet.has('atmospheric')) {
      return 'You seem drawn to restrained, atmospheric work — imagery with stillness, distance, and a quiet emotional pull.';
    }
    if (moodSet.has('kinetic') || moodSet.has('urban')) {
      return 'Your eye leans toward motion-forward frames — urban fragments, graphic rhythm, and charged visual momentum.';
    }
    if (moodSet.has('intimate')) {
      return 'You gravitate toward intimate frames — close, attentive imagery that carries emotion through subtle detail.';
    }
    if (moodSet.has('expansive') || moodSet.has('natural')) {
      return 'You seem to favor contemplative, open compositions — natural space, patient pacing, and reflective light.';
    }
    return 'You seem to prefer composed, visually patient work — images that stay with you rather than announce themselves.';
  })();

  const supportHint =
    topCountries.length > 0 || topRegions.length > 0
      ? ` The strongest geographic pull in this session is ${[...topRegions.map(([r]) => r), ...topCountries.map(([c]) => c)]
          .slice(0, 1)
          .join(', ')}.`
      : '';

  const summaryParts: string[] = [descriptor];
  if (repeatCount > 0 && longestDwell > 12000) {
    summaryParts.push('There is clear repeat engagement around that visual mood.');
  }
  if (supportHint) {
    summaryParts.push(supportHint.trim());
  }
  if (totalDwell < 12000 && repeatCount === 0) {
    summaryParts.length = 0;
    summaryParts.push('Engagement is still early; the style signal is not stable yet.');
  }

  const engagementSummary = `Signals: dwell-dominant=${Math.round(
    (longestDwell / Math.max(1, totalDwell)) * 100
  )}%, revisits=${repeatCount}, tag-overlap=${topTags.length}.`;

  const topDwellItems = [...dwellByVideo.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([videoId, dwellMs]) => ({
      videoId,
      title: byId.get(videoId)?.title ?? videoId,
      dwellMs,
    }));

  const likedWorkIds = [...scoreByVideo.entries()]
    .filter(([videoId, score]) => {
      const dwell = dwellByVideo.get(videoId) ?? 0;
      const revisit = revisitCount.get(videoId) ?? 0;
      return score >= 3.6 || dwell >= 12000 || revisit >= 1;
    })
    .sort((a, b) => b[1] - a[1])
    .map(([videoId]) => videoId)
    .slice(0, 8);

  const dislikedWorkIds = [...scoreByVideo.entries()]
    .filter(([videoId, score]) => {
      const dwell = dwellByVideo.get(videoId) ?? 0;
      const opens = openCount.get(videoId) ?? 0;
      return opens >= 1 && dwell > 0 && dwell < 3000 && score < 1.2;
    })
    .map(([videoId]) => videoId)
    .slice(0, 8);

  return {
    summary: summaryParts.join(' ').trim(),
    engagementSummary,
    styleSignals: styleSignals.slice(0, 6),
    topDwellItems,
    likedWorkIds,
    dislikedWorkIds,
  };
}
