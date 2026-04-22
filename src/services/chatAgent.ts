import type { Video } from '../types/video';

export interface ChatRecommendation {
  id: string;
  title: string;
  subtitle: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  recommendations?: ChatRecommendation[];
}

export interface ReelJustResolvedInput {
  artworkId: string;
  title: string;
  priorUserMessage: string;
}

export interface ChatContextInput {
  currentArtworkId?: string | null;
  artworks: Array<{
    id: string;
    title: string;
    notes?: string;
    tags?: string[];
    country?: string;
    stateOrRegion?: string;
    city?: string;
    aspectRatio?: string;
  }>;
  tasteSummary?: string;
  engagementSummary?: string;
  styleSignals?: string[];
  topDwellItems?: Array<{ videoId: string; title: string; dwellMs: number }>;
  likedWorkIds?: string[];
  dislikedWorkIds?: string[];
  instagramUrl?: string;
  email?: string;
  supportUrl?: string;
  reelJustResolved?: ReelJustResolvedInput | null;
}

export function buildArtworkContext(videos: Video[]): ChatContextInput['artworks'] {
  return videos.map((v) => ({
    id: v.id,
    title: v.title,
    notes: v.notes,
    tags: v.tags,
    country: v.country || v.location.country,
    stateOrRegion: v.stateOrRegion || v.location.stateOrRegion,
    city: v.city,
    aspectRatio: v.aspectRatio,
  }));
}

export interface ChatReplyResult {
  reply: string;
  recommendations?: ChatRecommendation[];
}

export async function requestChatReply(args: {
  message: string;
  history: ChatMessage[];
  context: ChatContextInput;
}): Promise<ChatReplyResult> {
  const res = await fetch('/api/portfolio/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: args.message,
      history: args.history.map(({ role, content }) => ({ role, content })),
      context: args.context,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as ChatReplyResult & { error?: string };
  if (!res.ok) {
    return {
      reply:
        data.reply ??
        "I can still help you explore the work here. Try asking about one specific piece or the visual thread you've noticed.",
    };
  }
  return {
    reply:
      data.reply ??
      "I can help you navigate the work here, or reflect on a specific piece if you want to start there.",
    recommendations: data.recommendations,
  };
}
