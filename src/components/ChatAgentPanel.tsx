import { useEffect, useMemo, useRef, useState } from 'react';
import type { Video } from '../types/video';
import { fetchArtistProfile } from '../services/ownerApi';
import {
  buildArtworkContext,
  requestChatReply,
  type ChatMessage,
  type ChatRecommendation,
} from '../services/chatAgent';
import type { TasteProfile } from '../utils/tasteProfiler';
import {
  detectAmbiguousPieceInterest,
  extractLocationPrefsFromMessage,
  messageNamesKnownTitle,
  MANUAL_PICKER_OPEN_LINES,
  PIECE_DISAMBIGUATION_OPEN_LINES,
  pickAssistantDisambiguationLine,
  secondaryFieldModeForCountry,
  wantsExplicitStillChoiceWithoutSelection,
} from '../utils/pieceDisambiguation';
import styles from './ChatAgentPanel.module.css';

interface ChatAgentPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  videos: Video[];
  selectedVideoId: string | null;
  tasteProfile: TasteProfile;
  onNavigateToReel?: (video: Video) => void;
}

interface PieceIdentifierState {
  open: boolean;
  pendingMessage: string;
  country: string;
  secondary: string;
}

function validatedSecondaryForOpen(videos: Video[], country: string, secondary: string): string {
  if (!country || !secondary) return '';
  const mode = secondaryFieldModeForCountry(videos, country);
  if (mode === 'city') {
    const ok = videos.some(
      (v) =>
        (v.country || v.location.country || '').trim() === country && (v.city || '').trim() === secondary
    );
    return ok ? secondary : '';
  }
  if (mode === 'region') {
    const ok = videos.some(
      (v) =>
        (v.country || v.location.country || '').trim() === country &&
        (v.stateOrRegion || v.location.stateOrRegion || '').trim() === secondary
    );
    return ok ? secondary : '';
  }
  return '';
}

function effectiveArtworkId(chatArtworkId: string | null, selectedVideoId: string | null): string | null {
  return chatArtworkId ?? selectedVideoId;
}

function pickRecNavLine(seed: string, title: string): string {
  const bank = [
    `Here’s one that sits close to that feeling — ${title}.`,
    `This piece leans in a related direction — ${title}.`,
    `This one carries a similar quiet — ${title}.`,
  ];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return bank[Math.abs(h) % bank.length];
}

export function ChatAgentPanel({
  open,
  onToggleOpen,
  videos,
  selectedVideoId,
  tasteProfile,
  onNavigateToReel,
}: ChatAgentPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content:
        "I can talk through a piece’s feeling, visual language, or the thread in what you’re drawn to.",
    },
  ]);
  const messagesRef = useRef<ChatMessage[]>(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [instagramUrl, setInstagramUrl] = useState<string | undefined>(undefined);
  const [email, setEmail] = useState<string | undefined>(undefined);
  const [chatArtworkId, setChatArtworkId] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState<PieceIdentifierState>({
    open: false,
    pendingMessage: '',
    country: '',
    secondary: '',
  });
  const scrollRef = useRef<HTMLDivElement>(null);

  const openIdentifierPanel = (pendingMessage: string, country = '', secondary = '') => {
    setIdentifier({
      open: true,
      pendingMessage,
      country,
      secondary,
    });
  };

  const closeIdentifierPanel = () => {
    setIdentifier({ open: false, pendingMessage: '', country: '', secondary: '' });
  };

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const profile = await fetchArtistProfile();
        if (!mounted) return;
        setInstagramUrl(profile.instagramUrl);
        setEmail(profile.email);
      } catch {
        // Keep optional profile links empty if fetch fails.
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!open || !scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open, identifier.open]);

  const artworkContext = useMemo(() => buildArtworkContext(videos), [videos]);
  const countries = useMemo(
    () =>
      Array.from(new Set(videos.map((v) => (v.country || v.location.country || '').trim()).filter(Boolean))).sort(),
    [videos]
  );

  const secondaryMode = useMemo(
    () => secondaryFieldModeForCountry(videos, identifier.country),
    [videos, identifier.country]
  );

  const secondOptions = useMemo(() => {
    if (!identifier.country) return [];
    const subset = videos.filter(
      (v) => (v.country || v.location.country || '').trim() === identifier.country
    );
    if (secondaryMode === 'city') {
      return Array.from(new Set(subset.map((v) => (v.city || '').trim()).filter(Boolean))).sort();
    }
    if (secondaryMode === 'region') {
      return Array.from(
        new Set(subset.map((v) => (v.stateOrRegion || v.location.stateOrRegion || '').trim()).filter(Boolean))
      ).sort();
    }
    return [];
  }, [videos, identifier.country, secondaryMode]);

  const filteredVideos = useMemo(() => {
    if (!identifier.country) return [];
    const mode = secondaryFieldModeForCountry(videos, identifier.country);
    return videos.filter((v) => {
      const c = (v.country || v.location.country || '').trim();
      if (c !== identifier.country) return false;
      if (!identifier.secondary) return true;
      if (mode === 'city') return (v.city || '').trim() === identifier.secondary;
      if (mode === 'region') return (v.stateOrRegion || v.location.stateOrRegion || '').trim() === identifier.secondary;
      return true;
    });
  }, [videos, identifier.country, identifier.secondary]);

  const focusVideo = useMemo(() => {
    const id = effectiveArtworkId(chatArtworkId, selectedVideoId);
    return id ? videos.find((v) => v.id === id) : undefined;
  }, [chatArtworkId, selectedVideoId, videos]);

  useEffect(() => {
    if (chatArtworkId && !videos.some((v) => v.id === chatArtworkId)) setChatArtworkId(null);
  }, [videos, chatArtworkId]);

  const buildContextBase = () => ({
    artworks: artworkContext,
    tasteSummary: tasteProfile.summary,
    engagementSummary: tasteProfile.engagementSummary,
    styleSignals: tasteProfile.styleSignals,
    topDwellItems: tasteProfile.topDwellItems,
    likedWorkIds: tasteProfile.likedWorkIds,
    dislikedWorkIds: tasteProfile.dislikedWorkIds,
    instagramUrl,
    email,
  });

  const askWithStill = async (chosenVideoId: string) => {
    const chosen = videos.find((v) => v.id === chosenVideoId);
    const title = chosen?.title ?? 'this piece';
    const prior = identifier.pendingMessage.trim();
    setChatArtworkId(chosenVideoId);
    setSending(true);

    const historyForApi = messagesRef.current.slice(-14);
    const userMessage = prior
      ? `[Studio Guide: the user tapped "${title}" in the inline still picker.]\n\n${prior}`
      : `[Studio Guide: the user tapped "${title}" in the inline still picker.]\n\nLet’s talk about this piece — its mood, palette, and sense of place.`;

    const { reply, recommendations } = await requestChatReply({
      message: userMessage,
      history: historyForApi,
      context: {
        ...buildContextBase(),
        currentArtworkId: chosenVideoId,
        reelJustResolved: {
          artworkId: chosenVideoId,
          title,
          priorUserMessage: prior || '(picked from the selector without extra text)',
        },
      },
    });
    setMessages((prev) => [...prev, { role: 'assistant', content: reply, recommendations }]);
    closeIdentifierPanel();
    setSending(false);
  };

  const clearRecommendationsAt = (idx: number) => {
    setMessages((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, recommendations: undefined } : m))
    );
  };

  const handleRecommendationClick = (messageIndex: number, rec: ChatRecommendation) => {
    const v = videos.find((x) => x.id === rec.id);
    if (!v) return;
    setChatArtworkId(v.id);
    onNavigateToReel?.(v);
    clearRecommendationsAt(messageIndex);
    setMessages((prev) => [...prev, { role: 'assistant', content: pickRecNavLine(rec.id, v.title) }]);
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setDraft('');
    setSending(true);
    const nextHistory = [...messagesRef.current, { role: 'user' as const, content: text }];
    setMessages(nextHistory);

    const namedTitle = messageNamesKnownTitle(text, videos);
    const ambig = detectAmbiguousPieceInterest(text, selectedVideoId, videos);
    const wantsManualPick = !selectedVideoId && wantsExplicitStillChoiceWithoutSelection(text);

    if (!namedTitle && ambig.trigger) {
      const line = pickAssistantDisambiguationLine(text, PIECE_DISAMBIGUATION_OPEN_LINES);
      const sec = validatedSecondaryForOpen(videos, ambig.prefs.country, ambig.prefs.secondary);
      setMessages((prev) => [...prev, { role: 'assistant', content: line }]);
      openIdentifierPanel(text, ambig.prefs.country, sec);
      setSending(false);
      return;
    }

    if (!namedTitle && wantsManualPick) {
      const line = pickAssistantDisambiguationLine(text, MANUAL_PICKER_OPEN_LINES);
      const prefs = extractLocationPrefsFromMessage(text, videos);
      const sec = validatedSecondaryForOpen(videos, prefs.country, prefs.secondary);
      setMessages((prev) => [...prev, { role: 'assistant', content: line }]);
      openIdentifierPanel(text, prefs.country, sec);
      setSending(false);
      return;
    }

    const currentId = effectiveArtworkId(chatArtworkId, selectedVideoId);
    const { reply, recommendations } = await requestChatReply({
      message: text,
      history: nextHistory.slice(-14),
      context: {
        ...buildContextBase(),
        currentArtworkId: currentId,
        reelJustResolved: null,
      },
    });
    setMessages((prev) => [...prev, { role: 'assistant', content: reply, recommendations }]);
    setSending(false);
  };

  const onChooseStillClick = () => {
    const trimmed = draft.trim();
    const prefs = extractLocationPrefsFromMessage(trimmed, videos);
    const sec = validatedSecondaryForOpen(videos, prefs.country, prefs.secondary);
    setMessages((prev) => {
      let next = prev;
      if (trimmed) next = [...next, { role: 'user' as const, content: trimmed }];
      return [
        ...next,
        {
          role: 'assistant' as const,
          content: pickAssistantDisambiguationLine(trimmed || 'manual', PIECE_DISAMBIGUATION_OPEN_LINES),
        },
      ];
    });
    openIdentifierPanel(trimmed, prefs.country, sec);
    setDraft('');
  };

  if (!open) {
    return (
      <div className={styles.dock}>
        <button type="button" className={styles.collapsedBtn} onClick={onToggleOpen}>
          ⋆˚✿˖° Open Studio Guide
        </button>
      </div>
    );
  }

  return (
    <div className={styles.dock}>
      <section className={styles.panel}>
        <div className={styles.topBlock}>
          <header className={styles.header}>
            <p className={styles.title}>Studio Guide</p>
            <button type="button" className={styles.closeBtn} onClick={onToggleOpen}>
              Close
            </button>
          </header>
          {focusVideo && (
            <div className={styles.focusBar}>
              <span className={styles.focusLabel}>Speaking about</span>
              <span className={styles.focusTitle}>{focusVideo.title}</span>
              {chatArtworkId && (
                <button type="button" className={styles.focusClear} onClick={() => setChatArtworkId(null)}>
                  Clear chat focus
                </button>
              )}
            </div>
          )}
        </div>
        <div className={styles.messages} ref={scrollRef}>
          {messages.map((m, idx) => (
            <div
              key={`msg-${idx}`}
              className={`${styles.messageBlock} ${m.role === 'user' ? styles.messageBlockUser : ''}`}
            >
              <div
                className={`${styles.bubble} ${m.role === 'assistant' ? styles.assistant : styles.user}`}
              >
                {m.content}
              </div>
              {m.role === 'assistant' && m.recommendations && m.recommendations.length > 0 && (
                <div className={styles.recRowWrap}>
                  <p className={styles.recRowLabel}>Similar in the collection</p>
                  <div className={styles.recRow}>
                    {m.recommendations.map((rec) => {
                      const v = videos.find((x) => x.id === rec.id);
                      if (!v) return null;
                      return (
                        <button
                          key={rec.id}
                          type="button"
                          className={styles.recChip}
                          onClick={() => handleRecommendationClick(idx, rec)}
                          title={rec.title}
                        >
                          <img src={v.thumbnailPath} alt="" className={styles.recChipImg} />
                          <span className={styles.recChipTitle}>{rec.title}</span>
                          <span className={styles.recChipSub}>{rec.subtitle}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ))}
          {identifier.open && (
            <div className={styles.subpanel}>
              <div className={styles.subpanelHead}>
                <span className={styles.subpanelTitle}>Identify a piece</span>
                <button type="button" className={styles.subpanelDismiss} onClick={closeIdentifierPanel}>
                  Not now
                </button>
              </div>
              {selectedVideoId && videos.find((v) => v.id === selectedVideoId) && (
                <button
                  type="button"
                  className={styles.suggestOpen}
                  disabled={sending}
                  onClick={() => void askWithStill(selectedVideoId)}
                >
                  <img
                    className={styles.suggestOpenThumb}
                    src={videos.find((v) => v.id === selectedVideoId)?.thumbnailPath}
                    alt={videos.find((v) => v.id === selectedVideoId)?.title ?? ''}
                  />
                  <span>Continue with the piece you have open</span>
                </button>
              )}
              <p className={styles.subpanelMicro}>
                Narrow by place, then tap the still. You don’t need the exact title.
              </p>
              <div className={styles.subpanelFields}>
                <label className={styles.fieldBlock}>
                  <span className={styles.fieldLabel}>Country</span>
                  <select
                    className={styles.select}
                    value={identifier.country}
                    onChange={(e) =>
                      setIdentifier((prev) => ({ ...prev, country: e.target.value, secondary: '' }))
                    }
                  >
                    <option value="">Where is it from?</option>
                    {countries.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                {identifier.country && secondaryMode !== 'none' && (
                  <label className={styles.fieldBlock}>
                    <span className={styles.fieldLabel}>
                      {secondaryMode === 'city' ? 'City' : 'State / region'}
                    </span>
                    <select
                      className={styles.select}
                      value={identifier.secondary}
                      onChange={(e) => setIdentifier((prev) => ({ ...prev, secondary: e.target.value }))}
                    >
                      <option value="">All in this country</option>
                      {secondOptions.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {!identifier.country ? (
                <p className={styles.subpanelHint}>Choose a country to see the matching stills.</p>
              ) : filteredVideos.length === 0 ? (
                <div className={styles.subpanelResults}>
                  <p className={styles.subpanelHint}>
                    Nothing in the collection matches that place yet. Try another country or loosen the area filter.
                  </p>
                </div>
              ) : (
                <div className={styles.subpanelResults}>
                  <p className={styles.subpanelHint}>
                    {filteredVideos.length} still{filteredVideos.length === 1 ? '' : 's'} here — tap the one you mean.
                  </p>
                  <div className={styles.thumbGrid}>
                    {filteredVideos.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className={styles.thumbCard}
                        onClick={() => void askWithStill(v.id)}
                        disabled={sending}
                        title={v.title}
                      >
                        <div className={styles.thumbCardImg}>
                          <img src={v.thumbnailPath} alt="" />
                        </div>
                        <div className={styles.thumbCardMeta}>
                          <span className={styles.thumbCardTitle}>{v.title}</span>
                          <span className={styles.thumbCardSub}>
                            {[v.stateOrRegion || v.location.stateOrRegion, v.city].filter(Boolean).join(' · ') ||
                              'Location unspecified'}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <div className={styles.composer}>
          <button
            type="button"
            className={styles.pickBtn}
            onClick={onChooseStillClick}
            disabled={sending}
          >
            Choose still
          </button>
          <input
            className={styles.input}
            value={draft}
            placeholder="Ask about a piece, its mood, or the visual thread in what you’ve explored..."
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void send();
            }}
          />
          <button type="button" className={styles.send} onClick={() => void send()} disabled={sending}>
            {sending ? '...' : 'Send'}
          </button>
        </div>
      </section>
    </div>
  );
}
