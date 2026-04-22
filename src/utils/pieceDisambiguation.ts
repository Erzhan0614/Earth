import type { Video } from '../types/video';

export interface LocationPrefs {
  country: string;
  secondary: string;
  /** When true, `secondary` is a city name; otherwise state / province / region. */
  secondaryIsCity: boolean;
}

export interface AmbiguousPieceResult {
  trigger: boolean;
  prefs: LocationPrefs;
}

const US_STATE_ALIASES: Record<string, string> = {
  alabama: 'Alabama',
  alaska: 'Alaska',
  arizona: 'Arizona',
  arkansas: 'Arkansas',
  california: 'California',
  colorado: 'Colorado',
  connecticut: 'Connecticut',
  delaware: 'Delaware',
  florida: 'Florida',
  georgia: 'Georgia',
  hawaii: 'Hawaii',
  idaho: 'Idaho',
  illinois: 'Illinois',
  indiana: 'Indiana',
  iowa: 'Iowa',
  kansas: 'Kansas',
  kentucky: 'Kentucky',
  louisiana: 'Louisiana',
  maine: 'Maine',
  maryland: 'Maryland',
  massachusetts: 'Massachusetts',
  michigan: 'Michigan',
  minnesota: 'Minnesota',
  mississippi: 'Mississippi',
  missouri: 'Missouri',
  montana: 'Montana',
  nebraska: 'Nebraska',
  nevada: 'Nevada',
  'new hampshire': 'New Hampshire',
  'new jersey': 'New Jersey',
  'new mexico': 'New Mexico',
  'new york': 'New York',
  'north carolina': 'North Carolina',
  'north dakota': 'North Dakota',
  ohio: 'Ohio',
  oklahoma: 'Oklahoma',
  oregon: 'Oregon',
  pennsylvania: 'Pennsylvania',
  'rhode island': 'Rhode Island',
  'south carolina': 'South Carolina',
  'south dakota': 'South Dakota',
  tennessee: 'Tennessee',
  texas: 'Texas',
  utah: 'Utah',
  vermont: 'Vermont',
  virginia: 'Virginia',
  washington: 'Washington',
  'west virginia': 'West Virginia',
  wisconsin: 'Wisconsin',
  wyoming: 'Wyoming',
  ca: 'California',
  ny: 'New York',
  tx: 'Texas',
};

const COUNTRY_ALIASES: Record<string, string> = {
  usa: 'United States',
  'u.s.a': 'United States',
  'u.s.': 'United States',
  us: 'United States',
  america: 'United States',
  uk: 'United Kingdom',
  britain: 'United Kingdom',
  england: 'United Kingdom',
  prc: 'China',
};

function norm(s: string): string {
  return s.trim().toLowerCase();
}

/** Avoid short substring false positives (e.g. "us" inside "just"). */
function mentionsToken(haystack: string, needle: string): boolean {
  const n = needle.trim().toLowerCase();
  if (!n) return false;
  if (n.length <= 3) return new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(haystack);
  return haystack.toLowerCase().includes(n);
}

/** True if the message already names a portfolio title closely enough to skip disambiguation. */
export function messageNamesKnownTitle(message: string, videos: Video[]): boolean {
  const t = norm(message);
  if (t.length < 4) return false;
  for (const v of videos) {
    const title = (v.title || '').trim();
    if (title.length < 4) continue;
    const nt = norm(title);
    if (!nt) continue;
    if (t.includes(nt)) return true;
    if (nt.includes(t) && t.length >= 10) return true;
  }
  return false;
}

function hasAffectionOrPieceReaction(text: string): boolean {
  return /\b(love|loved|loves|like|liked|likes|adore|adored|enjoy|enjoyed|prefer|preferred|into|obsessed|drawn|favourite|favorite|struck)\b/i.test(
    text
  );
}

function hasAestheticPraise(text: string): boolean {
  return /\b(beautiful|gorgeous|stunning|amazing|wonderful|fantastic|incredible|breathtaking|lovely|nice|great)\b/i.test(
    text
  );
}

/**
 * Loose reference to one reel/piece among many, without naming a title.
 */
export function hasVaguePieceReference(text: string): boolean {
  const t = text.toLowerCase();
  if (
    /\b(one of these|one of the|one of those|that one|this one|that reel|this reel|that clip|this clip|that piece|this piece|that still|this still|that film|this film|that video|this video|which one|which piece|which reel|which clip)\b/.test(
      t
    )
  ) {
    return true;
  }
  if (/\b(the|that|this)\s+[a-z]{3,20}\s+one\b/i.test(text)) return true;
  if (/\b(that|this)\s+\w+\s+(reel|clip|piece|still|film)\b/i.test(text)) return true;
  if (/\b(reels?|clips?)\b/.test(t) && /\b(these|those|saw|watched|viewed)\b/.test(t)) return true;
  if (/\bfrom\s+[a-z]+/i.test(text)) return true;
  if (/\bwith the [a-z]+/i.test(t)) return true;
  if (/\b(the )?(coastal|beach|ocean|urban|city|mountain|forest|flower|flowery)\b/i.test(text) && /\bone\b/i.test(t)) {
    return true;
  }
  return false;
}

function messagePointsToDifferentPieceThanOpen(text: string): boolean {
  const t = text.toLowerCase();
  return (
    /\b(another|other|different|not this|not that|elsewhere|somewhere else)\b/.test(t) ||
    /\b(one of these|one of those|one of the)\b/.test(t)
  );
}

/**
 * User seems to want the assistant to pick a still / analyze "it" without naming a title.
 * (Manual picker path — not always affection-based.)
 */
export function wantsExplicitStillChoiceWithoutSelection(text: string): boolean {
  const t = text.toLowerCase();
  return (
    t.includes('a piece') ||
    t.includes('a still') ||
    t.includes('this one') ||
    t.includes('that one') ||
    t.includes('this still') ||
    t.includes('that still') ||
    t.includes('this piece') ||
    t.includes('that piece') ||
    t.includes('analyze it') ||
    t.includes('about this') ||
    t.includes('about that') ||
    t.includes('i like one of') ||
    t.includes('let me choose') ||
    t.includes('i want to choose') ||
    t.endsWith('analyze')
  );
}

export function pickAssistantDisambiguationLine(seed: string, bank: string[]): string {
  if (!bank.length) return '';
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return bank[Math.abs(h) % bank.length];
}

export const PIECE_DISAMBIGUATION_OPEN_LINES = [
  "You don’t need the title. Start with where it’s from, and I’ll narrow it down visually.",
  "We can locate it by place first—choose the country, then the area, and tap the still you mean.",
  "Let’s find it visually: where was it shot? I’ll show the matching stills so you can point to the one you mean.",
];

export const MANUAL_PICKER_OPEN_LINES = [
  "Let’s anchor this to a specific frame—narrow by place, then tap the still you want me to speak to.",
  "Choose where it lives in the collection, then select the still so I can stay precise.",
];

/** Infer country / secondary filters from free text against the current catalog. */
export function extractLocationPrefsFromMessage(message: string, videos: Video[]): LocationPrefs {
  let country = '';
  let secondary = '';
  let secondaryIsCity = false;

  const countries = Array.from(
    new Set(videos.map((v) => (v.country || v.location.country || '').trim()).filter(Boolean))
  ).sort((a, b) => b.length - a.length);

  for (const c of countries) {
    if (mentionsToken(message, c)) {
      country = c;
      break;
    }
  }

  if (!country) {
    for (const [alias, canonicalCountry] of Object.entries(COUNTRY_ALIASES)) {
      if (mentionsToken(message, alias)) {
        const match = countries.find((co) => co.toLowerCase() === canonicalCountry.toLowerCase());
        if (match) country = match;
        break;
      }
    }
  }

  const pool = country
    ? videos.filter((v) => (v.country || v.location.country || '').trim() === country)
    : videos;

  const cities = Array.from(new Set(pool.map((v) => (v.city || '').trim()).filter(Boolean))).sort(
    (a, b) => b.length - a.length
  );
  for (const city of cities) {
    if (mentionsToken(message, city)) {
      secondary = city;
      secondaryIsCity = true;
      if (!country) {
        const first = pool.find((v) => (v.city || '').trim() === city);
        if (first) country = (first.country || first.location.country || '').trim();
      }
      return { country, secondary, secondaryIsCity };
    }
  }

  const stateEntries = Object.entries(US_STATE_ALIASES).sort((a, b) => b[0].length - a[0].length);
  for (const [alias, stateName] of stateEntries) {
    if (mentionsToken(message, alias) || mentionsToken(message, stateName)) {
      const hasState = pool.some(
        (v) => (v.stateOrRegion || v.location.stateOrRegion || '').trim() === stateName
      );
      if (hasState) {
        secondary = stateName;
        secondaryIsCity = false;
        if (!country) {
          const first = pool.find((v) => (v.stateOrRegion || v.location.stateOrRegion || '').trim() === stateName);
          if (first) country = (first.country || first.location.country || '').trim();
        }
        return { country, secondary, secondaryIsCity };
      }
    }
  }

  const regions = Array.from(
    new Set(pool.map((v) => (v.stateOrRegion || v.location.stateOrRegion || '').trim()).filter(Boolean))
  ).sort((a, b) => b.length - a.length);

  for (const r of regions) {
    if (r.length > 2 && mentionsToken(message, r)) {
      secondary = r;
      secondaryIsCity = false;
      if (!country) {
        const first = pool.find((v) => (v.stateOrRegion || v.location.stateOrRegion || '').trim() === r);
        if (first) country = (first.country || first.location.country || '').trim();
      }
      return { country, secondary, secondaryIsCity };
    }
  }

  return { country, secondary, secondaryIsCity };
}

/**
 * Affection / interest toward a particular reel, but no clear title — guide visual disambiguation.
 */
export function detectAmbiguousPieceInterest(
  message: string,
  selectedVideoId: string | null,
  videos: Video[]
): AmbiguousPieceResult {
  const prefs = extractLocationPrefsFromMessage(message, videos);
  const text = message.trim();
  if (!text || videos.length === 0) {
    return { trigger: false, prefs };
  }

  if (messageNamesKnownTitle(text, videos)) {
    return { trigger: false, prefs };
  }

  if (selectedVideoId && !messagePointsToDifferentPieceThanOpen(text)) {
    const pointsAtOpen = /\b(this|that|here|it)\b/i.test(text) && !hasVaguePieceReference(text);
    if (pointsAtOpen && text.length < 120) {
      return { trigger: false, prefs };
    }
  }

  const affection = hasAffectionOrPieceReaction(text);
  const aesthetic = hasAestheticPraise(text);
  const vague = hasVaguePieceReference(text);

  const descriptiveHit =
    aesthetic &&
    vague &&
    /\b(coastal|beach|ocean|city|urban|mountain|forest|flower|china|california|japan|tokyo|paris)\b/i.test(text);

  const trigger =
    (affection && vague) ||
    (aesthetic && vague) ||
    descriptiveHit ||
    (affection && /\b(reel|reels|clip|clips|piece|pieces|still|stills)\b/i.test(text));

  return { trigger, prefs };
}

export function secondaryFieldModeForCountry(videos: Video[], country: string): 'city' | 'region' | 'none' {
  const subset = country
    ? videos.filter((v) => (v.country || v.location.country || '').trim() === country)
    : videos;
  const hasCity = subset.some((v) => (v.city || '').trim().length > 0);
  if (hasCity) return 'city';
  const hasRegion = subset.some((v) => (v.stateOrRegion || v.location.stateOrRegion || '').trim().length > 0);
  if (hasRegion) return 'region';
  return 'none';
}
