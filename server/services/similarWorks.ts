/** Shape aligned with `ArtworkContext` in chatAgent (kept local to avoid circular imports). */
export interface SimilarArtworkMeta {
  id: string;
  title: string;
  notes?: string;
  tags?: string[];
  country?: string;
  stateOrRegion?: string;
  city?: string;
}

function norm(s: string | undefined): string {
  return (s ?? '').trim().toLowerCase();
}

function tokenizeNotes(notes: string | undefined): Set<string> {
  const out = new Set<string>();
  if (!notes) return out;
  for (const w of notes.toLowerCase().split(/[^a-z0-9]+/i)) {
    if (w.length > 3) out.add(w);
  }
  return out;
}

/**
 * Rank other portfolio items by tag / place / loose notes overlap (no embeddings).
 */
export function computeSimilarWorkIds(
  artworks: SimilarArtworkMeta[],
  currentId: string,
  limit: number
): string[] {
  const cur = artworks.find((a) => a.id === currentId);
  if (!cur || artworks.length < 2) return [];

  const curTags = new Set((cur.tags ?? []).map((t) => norm(t)).filter(Boolean));
  const curNotes = tokenizeNotes(cur.notes);
  const cCountry = norm(cur.country);
  const cReg = norm(cur.stateOrRegion);
  const cCity = norm(cur.city);

  const scoreFor = (a: SimilarArtworkMeta): number => {
    if (a.id === currentId) return -1e9;
    let s = 0;
    const aCountry = norm(a.country);
    const aReg = norm(a.stateOrRegion);
    const aCity = norm(a.city);
    if (cCity && aCity && cCity === aCity) s += 6;
    else if (cReg && aReg && cReg === aReg) s += 3.5;
    else if (cCountry && aCountry && cCountry === aCountry) s += 1.8;

    const aTags = new Set((a.tags ?? []).map((t) => norm(t)).filter(Boolean));
    for (const t of aTags) {
      if (curTags.has(t)) s += 2.8;
    }
    const aNotes = tokenizeNotes(a.notes);
    for (const w of aNotes) {
      if (curNotes.has(w)) s += 1.1;
    }
    return s;
  };

  const scored = [...artworks]
    .filter((a) => a.id !== currentId)
    .map((a) => ({ a, s: scoreFor(a) }))
    .sort((x, y) => y.s - x.s);
  const ranked = scored
    .filter(({ s }) => s > 0.25)
    .slice(0, limit)
    .map(({ a }) => a.id);
  if (ranked.length > 0) return ranked;
  /* Weak fallback: same country only */
  const cc = norm(cur.country);
  if (!cc) return [];
  return scored
    .filter(({ a }) => norm(a.country) === cc)
    .slice(0, limit)
    .map(({ a }) => a.id);
}

export function buildRecommendationSummaries(
  artworks: SimilarArtworkMeta[],
  ids: string[]
): Array<{ id: string; title: string; subtitle: string }> {
  return ids.map((id) => {
    const a = artworks.find((x) => x.id === id);
    const title = a?.title ?? id;
    const place = [a?.stateOrRegion, a?.city].filter(Boolean).join(' · ') || a?.country || '';
    const tagHint = (a?.tags ?? []).slice(0, 2).join(' · ');
    const subtitle = [place, tagHint].filter(Boolean).join(' — ') || 'Portfolio work';
    return { id, title, subtitle };
  });
}
