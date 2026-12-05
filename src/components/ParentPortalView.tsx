import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  FolderArchive,
  Headphones,
  Loader2,
  Plus,
  Rss,
  Trash2,
} from 'lucide-react';
import {
  formatDuration,
  resolveStory,
  slugifyFilename,
  type ChildGender,
  type StoryLanguage,
  type StoryMood,
} from '../lib/frenchTemplate';
import type { PublishedStoryRecord } from '../lib/firestoreStore';
import { DICTIONARIES } from '../lib/i18n';
import { AudioPlayerDeck } from './AudioPlayerDeck';
import { BetaUnlockModal } from './BetaUnlockModal';

interface ParentPortalViewProps {
  publishedStories: PublishedStoryRecord[];
  loadingCatalog: boolean;
  uiLang: StoryLanguage;
  onChangeUiLang: (lang: StoryLanguage) => void;
  activeSection: 'stories' | 'playlist';
  onChangeSection: (section: 'stories' | 'playlist') => void;
  playlistIds: string[];
  onAddToPlaylist: (storyId: string) => void;
  onRemoveFromPlaylist: (index: number) => void;
  onMovePlaylistItem: (index: number, delta: -1 | 1) => void;
  onOpenCreatorStudio: () => void;
}

const MOOD_IMAGE: Record<StoryMood, string> = {
  bedtime: '/src/assets/images/mood_bedtime_moon_1796438390367.jpg',
  morning: '/src/assets/images/mood_morning_garden_1796438390770.jpg',
  adventure: '/src/assets/images/hero_storybook_atelier_1796438389717.jpg',
};

export function ParentPortalView({
  publishedStories,
  loadingCatalog,
  uiLang,
  onChangeUiLang,
  activeSection,
  onChangeSection,
  playlistIds,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  onMovePlaylistItem,
  onOpenCreatorStudio,
}: ParentPortalViewProps) {
  const dict = DICTIONARIES[uiLang];

  const [childName, setChildName] = useState<string>(() => {
    try {
      return localStorage.getItem('contine_child_name') || 'Léo';
    } catch {
      return 'Léo';
    }
  });
  const [childGender, setChildGender] = useState<ChildGender>(() => {
    try {
      return localStorage.getItem('contine_child_gender') === 'F' ? 'F' : 'M';
    } catch {
      return 'M';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('contine_child_name', childName);
      localStorage.setItem('contine_child_gender', childGender);
    } catch {
      // Ignore storage errors
    }
  }, [childName, childGender]);

  const [moodFilter, setMoodFilter] = useState<'all' | StoryMood>('all');
  const [storyLangFilter, setStoryLangFilter] = useState<'all' | StoryLanguage>('all');
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);

  // Audio playback state (single story + playlist)
  const [singleAudioUrl, setSingleAudioUrl] = useState<string | null>(null);
  const [singleDuration, setSingleDuration] = useState<number | null>(null);
  const [singleCached, setSingleCached] = useState<boolean | null>(null);
  const [isPreparingSingle, setIsPreparingSingle] = useState(false);
  const [singleError, setSingleError] = useState<string | null>(null);

  const [playlistAudioUrl, setPlaylistAudioUrl] = useState<string | null>(null);
  const [playlistDuration, setPlaylistDuration] = useState<number | null>(null);
  const [playlistCached, setPlaylistCached] = useState<boolean | null>(null);
  const [isPreparingPlaylist, setIsPreparingPlaylist] = useState(false);
  const [playlistError, setPlaylistError] = useState<string | null>(null);

  // Per-track MP3 export + Private Podcast RSS feed state
  const [trackBundle, setTrackBundle] = useState<{
    bundleId: string;
    zipUrl: string;
    zipFilename: string;
    rssUrl: string;
    totalDurationSeconds: number;
    tracks: Array<{
      index: number;
      title: string;
      filename: string;
      durationSeconds: number;
      downloadUrl: string;
    }>;
  } | null>(null);
  const [isPreparingBundle, setIsPreparingBundle] = useState(false);
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [rssCopied, setRssCopied] = useState(false);

  // Beta MP3 Download Modal state
  const [modalMode, setModalMode] = useState<'single' | 'playlist' | null>(null);

  const availableLanguages = useMemo(() => {
    const langs = new Set(publishedStories.map((s) => s.language));
    return Array.from(langs);
  }, [publishedStories]);

  const filteredStories = useMemo(() => {
    return publishedStories.filter((story) => {
      if (moodFilter !== 'all' && story.mood !== moodFilter) return false;
      if (storyLangFilter !== 'all' && story.language !== storyLangFilter) return false;
      return true;
    });
  }, [publishedStories, moodFilter, storyLangFilter]);

  const selectedStory = useMemo(() => {
    if (selectedStoryId) {
      const found = publishedStories.find((s) => s.id === selectedStoryId);
      if (found) return found;
    }
    return filteredStories[0] || publishedStories[0] || null;
  }, [publishedStories, filteredStories, selectedStoryId]);

  const effectiveChildName =
    childName.trim() || (uiLang === 'zh' ? '乐乐' : uiLang === 'en' ? 'Leo' : 'Léo');

  // Reset cached audio URLs whenever child name, gender, or story changes
  useEffect(() => {
    setSingleAudioUrl(null);
    setSingleCached(null);
    setSingleError(null);
  }, [selectedStory?.id, effectiveChildName, childGender]);

  useEffect(() => {
    setPlaylistAudioUrl(null);
    setPlaylistCached(null);
    setPlaylistError(null);
    setTrackBundle(null);
    setBundleError(null);
    setRssCopied(false);
  }, [playlistIds, effectiveChildName, childGender]);

  const storyMap = useMemo(
    () => new Map(publishedStories.map((s) => [s.id, s])),
    [publishedStories]
  );

  const playlistTracks = useMemo(
    () =>
      playlistIds
        .map((id) => storyMap.get(id))
        .filter((s): s is PublishedStoryRecord => Boolean(s)),
    [playlistIds, storyMap]
  );

  const totalPlaylistSeconds = playlistTracks.reduce(
    (sum, item) => sum + item.estimatedSeconds,
    0
  );

  const prepareSingleAudio = async (): Promise<string | null> => {
    if (!selectedStory) return null;
    setIsPreparingSingle(true);
    setSingleError(null);
    try {
      const resolved = resolveStory(
        selectedStory.polishedTemplate,
        effectiveChildName,
        childGender,
        selectedStory.language
      );
      const res = await fetch('/api/tts/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: resolved,
          voiceName: selectedStory.voiceName,
          pace: selectedStory.pace,
          language: selectedStory.language,
        }),
      });
      const data = (await res.json()) as {
        audioUrl?: string;
        durationSeconds?: number;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !data.audioUrl) {
        throw new Error(data.error || 'Synthèse audio indisponible.');
      }
      setSingleAudioUrl(data.audioUrl);
      setSingleDuration(data.durationSeconds ?? selectedStory.estimatedSeconds);
      setSingleCached(Boolean(data.cached));
      return data.audioUrl;
    } catch (err) {
      setSingleError(err instanceof Error ? err.message : 'Erreur audio.');
      return null;
    } finally {
      setIsPreparingSingle(false);
    }
  };

  const preparePlaylistAudio = async (): Promise<string | null> => {
    if (playlistTracks.length === 0) return null;
    setIsPreparingPlaylist(true);
    setPlaylistError(null);
    try {
      const tracks = playlistTracks.map((story) => ({
        text: resolveStory(
          story.polishedTemplate,
          effectiveChildName,
          childGender,
          story.language
        ),
        voiceName: story.voiceName,
        pace: story.pace,
        language: story.language,
      }));
      const res = await fetch('/api/tts/playlist/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tracks }),
      });
      const data = (await res.json()) as {
        audioUrl?: string;
        durationSeconds?: number;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !data.audioUrl) {
        throw new Error(data.error || 'Compilation audio indisponible.');
      }
      setPlaylistAudioUrl(data.audioUrl);
      setPlaylistDuration(data.durationSeconds ?? totalPlaylistSeconds);
      setPlaylistCached(Boolean(data.cached));
      return data.audioUrl;
    } catch (err) {
      setPlaylistError(err instanceof Error ? err.message : 'Erreur de compilation.');
      return null;
    } finally {
      setIsPreparingPlaylist(false);
    }
  };

  const prepareTrackBundle = async () => {
    if (playlistTracks.length === 0) return;
    setIsPreparingBundle(true);
    setBundleError(null);
    setRssCopied(false);
    try {
      const tracks = playlistTracks.map((story) => ({
        title: resolveStory(story.title, effectiveChildName, childGender, story.language),
        description: resolveStory(
          story.parentSummary || '',
          effectiveChildName,
          childGender,
          story.language
        ),
        text: resolveStory(
          story.polishedTemplate,
          effectiveChildName,
          childGender,
          story.language
        ),
        voiceName: story.voiceName,
        pace: story.pace,
        language: story.language,
      }));
      const res = await fetch('/api/tts/playlist/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          childName: effectiveChildName,
          language: uiLang,
          tracks,
        }),
      });
      const data = (await res.json()) as {
        bundleId?: string;
        zipUrl?: string;
        zipFilename?: string;
        rssUrl?: string;
        totalDurationSeconds?: number;
        tracks?: Array<{
          index: number;
          title: string;
          filename: string;
          durationSeconds: number;
          downloadUrl: string;
        }>;
        error?: string;
      };
      if (!res.ok || !data.bundleId || !data.zipUrl || !data.rssUrl || !data.tracks) {
        throw new Error(data.error || 'Export des pistes indisponible.');
      }
      setTrackBundle({
        bundleId: data.bundleId,
        zipUrl: data.zipUrl,
        zipFilename: data.zipFilename || 'tinypod-tales-tracks.zip',
        rssUrl: data.rssUrl,
        totalDurationSeconds: data.totalDurationSeconds ?? totalPlaylistSeconds,
        tracks: data.tracks,
      });
    } catch (err) {
      setBundleError(err instanceof Error ? err.message : 'Erreur export pistes.');
    } finally {
      setIsPreparingBundle(false);
    }
  };

  const fullRssUrl =
    trackBundle && typeof window !== 'undefined'
      ? `${window.location.origin}${trackBundle.rssUrl}`
      : trackBundle?.rssUrl || '';

  const handleCopyRssUrl = async () => {
    if (!fullRssUrl) return;
    try {
      await navigator.clipboard.writeText(fullRssUrl);
      setRssCopied(true);
      setTimeout(() => setRssCopied(false), 2500);
    } catch {
      // Fallback ignored if clipboard permission unavailable
    }
  };

  const triggerDownload = (url: string, rawTitle: string) => {
    const href = `${url}?download=1&filename=${encodeURIComponent(
      `${slugifyFilename(rawTitle)}-${slugifyFilename(effectiveChildName)}`
    )}&title=${encodeURIComponent(rawTitle)}&childName=${encodeURIComponent(effectiveChildName)}`;
    const link = document.createElement('a');
    link.href = href;
    link.download = '';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const selectedResolvedTitle = selectedStory
    ? resolveStory(
        selectedStory.title,
        effectiveChildName,
        childGender,
        selectedStory.language
      )
    : '';

  const selectedResolvedText = selectedStory
    ? resolveStory(
        selectedStory.polishedTemplate,
        effectiveChildName,
        childGender,
        selectedStory.language
      )
    : '';

  const selectedResolvedSummary = selectedStory
    ? resolveStory(
        selectedStory.parentSummary || '',
        effectiveChildName,
        childGender,
        selectedStory.language
      )
    : '';

  return (
    <div className="space-y-8">
      {/* Hero + Child Personalization Bar */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between space-y-6 bg-alabaster border border-stone rounded-2xl p-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-taupe">{dict.heroEyebrow}</span>
              <div className="flex items-center gap-1 p-1 bg-parchment rounded-lg">
                {(['fr', 'en', 'zh'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => onChangeUiLang(lang)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                      uiLang === lang ? 'bg-alabaster text-ink shadow-xs' : 'text-taupe hover:text-ink'
                    }`}
                  >
                    {lang.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <h1 className="text-3xl lg:text-4xl font-semibold text-ink leading-[1.14] tracking-tight">
              {dict.heroTitle}
            </h1>
            <p className="text-sm lg:text-base text-taupe leading-relaxed">
              {dict.heroSubtitle}
            </p>
          </div>

          <div className="border-t border-stone pt-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="parent-child-name" className="block text-xs font-semibold text-ink">
                  {dict.childNameLabel}
                </label>
                <input
                  id="parent-child-name"
                  type="text"
                  maxLength={40}
                  value={childName}
                  onChange={(e) => setChildName(e.target.value)}
                  placeholder={dict.childNamePlaceholder}
                  className="w-full px-3.5 py-2.5 bg-cream border border-stone rounded-lg text-sm font-medium text-ink focus:outline-none focus:border-terracotta"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-ink">{dict.genderLabel}</span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-parchment rounded-lg">
                  <button
                    type="button"
                    onClick={() => setChildGender('M')}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      childGender === 'M'
                        ? 'bg-alabaster text-ink shadow-xs'
                        : 'text-taupe hover:text-ink'
                    }`}
                  >
                    {dict.genderBoy}
                  </button>
                  <button
                    type="button"
                    onClick={() => setChildGender('F')}
                    className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      childGender === 'F'
                        ? 'bg-alabaster text-ink shadow-xs'
                        : 'text-taupe hover:text-ink'
                    }`}
                  >
                    {dict.genderGirl}
                  </button>
                </div>
              </div>
            </div>

            <p className="text-xs text-sage font-medium">{dict.listenFirstNote}</p>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="h-full min-h-[260px] rounded-2xl overflow-hidden border border-stone bg-parchment">
            <img
              src="/src/assets/images/hero_storybook_atelier_1796438389717.jpg"
              alt="Coin lecture doux pour tout-petits"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {activeSection === 'stories' ? (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-parchment rounded-lg">
                {(['all', 'bedtime', 'morning', 'adventure'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMoodFilter(m)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      moodFilter === m
                        ? 'bg-alabaster text-ink shadow-xs'
                        : 'text-taupe hover:text-ink'
                    }`}
                  >
                    {m === 'all' ? dict.filterAll : dict.moodLabels[m]}
                  </button>
                ))}
              </div>

              {availableLanguages.length > 1 ? (
                <div className="flex items-center gap-1 p-1 bg-parchment rounded-lg">
                  <button
                    type="button"
                    onClick={() => setStoryLangFilter('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      storyLangFilter === 'all'
                        ? 'bg-alabaster text-ink shadow-xs'
                        : 'text-taupe hover:text-ink'
                    }`}
                  >
                    {dict.filterLangAll}
                  </button>
                  {availableLanguages.map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setStoryLangFilter(l)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                        storyLangFilter === l
                          ? 'bg-alabaster text-ink shadow-xs'
                          : 'text-taupe hover:text-ink'
                      }`}
                    >
                      {dict.languageLabels[l]}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => onChangeSection('playlist')}
              className="text-xs font-semibold text-terracotta hover:underline whitespace-nowrap shrink-0"
            >
              {dict.navPlaylist} ({playlistTracks.length}) →
            </button>
          </div>

          {loadingCatalog ? (
            <div className="py-12 text-center text-sm text-taupe">
              Chargement des histoires…
            </div>
          ) : publishedStories.length === 0 ? (
            <div className="bg-alabaster border border-stone rounded-xl p-10 text-center space-y-4">
              <h2 className="text-xl font-semibold text-ink">{dict.emptyCatalogTitle}</h2>
              <p className="text-sm text-taupe max-w-lg mx-auto">{dict.emptyCatalogSubtitle}</p>
              <button
                type="button"
                onClick={onOpenCreatorStudio}
                className="px-4 py-2 bg-terracotta text-white text-xs font-semibold rounded-lg hover:bg-terracotta-dark transition-colors"
              >
                {dict.navCreator}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Story Cards Grid */}
              <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-5">
                {filteredStories.map((story) => {
                  const title = resolveStory(
                    story.title,
                    effectiveChildName,
                    childGender,
                    story.language
                  );
                  const summary = resolveStory(
                    story.parentSummary || story.polishedTemplate.slice(0, 150),
                    effectiveChildName,
                    childGender,
                    story.language
                  );
                  const isSelected = selectedStory?.id === story.id;
                  const inPlaylist = playlistIds.includes(story.id);

                  return (
                    <article
                      key={story.id}
                      className={`bg-alabaster border rounded-xl overflow-hidden transition-colors cursor-pointer ${
                        isSelected ? 'border-terracotta' : 'border-stone hover:border-taupe/50'
                      }`}
                      onClick={() => setSelectedStoryId(story.id)}
                    >
                      <div className="flex flex-col sm:flex-row">
                        <div className="sm:w-36 aspect-4/3 sm:aspect-auto bg-parchment shrink-0">
                          <img
                            src={MOOD_IMAGE[story.mood]}
                            alt={title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                          <div className="space-y-1.5">
                            <div className="text-xs text-taupe tabular-nums">
                              <span>{dict.moodLabels[story.mood]}</span>
                              {story.lessonTheme ? (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="text-sage font-semibold">
                                    {story.lessonTheme}
                                  </span>
                                </>
                              ) : null}
                              <span aria-hidden="true"> · </span>
                              <span>{dict.languageLabels[story.language]}</span>
                              <span aria-hidden="true"> · </span>
                              <span>{formatDuration(story.estimatedSeconds)}</span>
                            </div>
                            <h3 className="text-base font-semibold text-ink leading-snug">
                              {title}
                            </h3>
                            <p className="text-xs text-taupe line-clamp-3 leading-relaxed">
                              {summary}
                            </p>
                          </div>

                          <div
                            className="flex flex-wrap items-center gap-2 pt-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedStoryId(story.id)}
                              className="px-3 py-1.5 bg-ink text-cream text-xs font-semibold rounded-lg hover:bg-ink/90 transition-colors inline-flex items-center gap-1.5"
                            >
                              <Headphones className="w-3.5 h-3.5" />
                              <span>{dict.listenFree}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onAddToPlaylist(story.id)}
                              className="px-3 py-1.5 border border-stone bg-parchment text-ink text-xs font-medium rounded-lg hover:border-terracotta transition-colors inline-flex items-center gap-1"
                            >
                              {inPlaylist ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-sage" />
                                  <span>{dict.addedToPlaylist}</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{dict.addToPlaylist}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Right Column: Listen Free First + Beta Download + Personalized Story Preview */}
              {selectedStory ? (
                <div className="lg:col-span-6 space-y-5 lg:sticky lg:top-24">
                  <AudioPlayerDeck
                    title={selectedResolvedTitle}
                    subtitle={`${dict.moodLabels[selectedStory.mood]} · ${selectedStory.voiceName}`}
                    audioUrl={singleAudioUrl}
                    durationSeconds={singleDuration ?? selectedStory.estimatedSeconds}
                    isGenerating={isPreparingSingle}
                    cachedHit={singleCached}
                    error={singleError}
                    onGenerate={() => {
                      void prepareSingleAudio();
                    }}
                    canGenerate={true}
                    generateLabel={dict.listenFree}
                    generatingLabel={dict.audioPreparing}
                    downloadLabel={dict.getMp3}
                    readyHint={`${dict.listenFirstNote}`}
                    childName={effectiveChildName}
                    onRequestDownload={() => setModalMode('single')}
                  />

                  <div className="bg-alabaster border border-stone rounded-xl p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone pb-3">
                      <div>
                        <div className="text-xs text-taupe">{dict.previewReading}</div>
                        <h2 className="text-xl font-semibold text-ink mt-0.5">
                          {selectedResolvedTitle}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setModalMode('single')}
                        className="px-3.5 py-2 border border-stone bg-parchment text-ink text-xs font-semibold rounded-lg hover:border-terracotta transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{dict.getMp3}</span>
                      </button>
                    </div>

                    {selectedResolvedSummary || selectedStory.lessonTheme ? (
                      <div className="bg-parchment/60 border border-stone rounded-lg px-4 py-3 space-y-1">
                        <div className="text-xs font-semibold text-ink">
                          {dict.summaryLabel}
                          {selectedStory.lessonTheme ? (
                            <span className="text-sage">
                              {' '}
                              · {dict.lessonLabel} : {selectedStory.lessonTheme}
                            </span>
                          ) : null}
                        </div>
                        {selectedResolvedSummary ? (
                          <p className="text-xs text-taupe leading-relaxed">
                            {selectedResolvedSummary}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    <div className="text-[15.5px] leading-[1.7] text-ink whitespace-pre-line">
                      {selectedResolvedText}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>
      ) : (
        /* Custom Parent Playlist Section */
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 bg-alabaster border border-stone rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-semibold text-ink">{dict.playlistTitle}</h2>
                <p className="text-sm text-taupe mt-1">{dict.playlistSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => onChangeSection('stories')}
                className="text-xs font-semibold text-terracotta hover:underline whitespace-nowrap shrink-0"
              >
                + {dict.navStories}
              </button>
            </div>

            {playlistTracks.length === 0 ? (
              <div className="py-10 text-center space-y-4 border-t border-stone">
                <p className="text-sm text-taupe max-w-md mx-auto">{dict.playlistEmpty}</p>
                <button
                  type="button"
                  onClick={() => onChangeSection('stories')}
                  className="px-4 py-2 bg-ink text-cream text-xs font-semibold rounded-lg hover:bg-ink/90 transition-colors"
                >
                  {dict.navStories}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-stone border border-stone rounded-lg">
                {playlistTracks.map((story, idx) => {
                  const title = resolveStory(
                    story.title,
                    effectiveChildName,
                    childGender,
                    story.language
                  );
                  return (
                    <div
                      key={`${story.id}-${idx}`}
                      className="px-4 py-3 flex items-center justify-between gap-3 bg-cream/40"
                    >
                      <div className="min-w-0 flex items-center gap-3">
                        <span className="text-xs font-mono tabular-nums text-taupe w-5">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-ink truncate">{title}</div>
                          <div className="text-xs text-taupe tabular-nums">
                            {dict.moodLabels[story.mood]} · {formatDuration(story.estimatedSeconds)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMovePlaylistItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Monter"
                          className="p-1.5 rounded-md border border-stone bg-alabaster text-ink hover:bg-parchment disabled:opacity-35"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMovePlaylistItem(idx, 1)}
                          disabled={idx === playlistTracks.length - 1}
                          aria-label="Descendre"
                          className="p-1.5 rounded-md border border-stone bg-alabaster text-ink hover:bg-parchment disabled:opacity-35"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFromPlaylist(idx)}
                          aria-label="Retirer"
                          className="p-1.5 rounded-md border border-stone bg-alabaster text-taupe hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 bg-alabaster border border-stone rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-4">
              <img
                src="/src/assets/images/playlist_cover_cassette_1796438390651.jpg"
                alt="Livre et haut-parleur en bois"
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-lg object-cover border border-stone shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs text-taupe">
                  {playlistTracks.length} {playlistTracks.length > 1 ? 'histoires' : 'histoire'} ·{' '}
                  {effectiveChildName}
                </div>
                <h3 className="text-xl font-semibold text-ink truncate mt-0.5">
                  {dict.playlistTitle}
                </h3>
              </div>
            </div>

            <AudioPlayerDeck
              title={`Playlist ${effectiveChildName}`}
              subtitle={`${playlistTracks.length} histoires · ${formatDuration(totalPlaylistSeconds)}`}
              audioUrl={playlistAudioUrl}
              durationSeconds={playlistDuration ?? totalPlaylistSeconds}
              isGenerating={isPreparingPlaylist}
              cachedHit={playlistCached}
              error={playlistError}
              onGenerate={() => {
                void preparePlaylistAudio();
              }}
              canGenerate={playlistTracks.length > 0}
              generateLabel={dict.playlistListenAll}
              generatingLabel={dict.audioPreparing}
              downloadLabel={dict.playlistGetMp3}
              readyHint={dict.listenFirstNote}
              disabledHint={dict.playlistEmpty}
              childName={effectiveChildName}
              onRequestDownload={() => setModalMode('playlist')}
            />

            {/* Per-Track MP3 Export (Spotify / Yoto / Toniebox) & Private Podcast RSS */}
            <div className="border-t border-stone pt-5 space-y-4">
              <div className="space-y-1">
                <h4 className="text-sm font-semibold text-ink">{dict.exportSectionTitle}</h4>
                <p className="text-xs text-taupe leading-relaxed">{dict.exportSectionSubtitle}</p>
              </div>

              <button
                type="button"
                onClick={() => {
                  void prepareTrackBundle();
                }}
                disabled={playlistTracks.length === 0 || isPreparingBundle}
                className="w-full py-2.5 px-4 bg-ink text-cream text-xs font-semibold rounded-lg hover:bg-ink/90 disabled:opacity-45 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2"
              >
                {isPreparingBundle ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{dict.exportPreparingBtn}</span>
                  </>
                ) : (
                  <>
                    <FolderArchive className="w-3.5 h-3.5" />
                    <span>{dict.exportPrepareBtn}</span>
                  </>
                )}
              </button>

              {bundleError ? (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {bundleError}
                </div>
              ) : null}

              {trackBundle ? (
                <div className="space-y-4 pt-1">
                  <a
                    href={trackBundle.zipUrl}
                    download={trackBundle.zipFilename}
                    className="w-full py-2.5 px-4 bg-terracotta text-white text-xs font-semibold rounded-lg hover:bg-terracotta-dark transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{dict.exportZipBtn}</span>
                  </a>

                  <div className="divide-y divide-stone border border-stone rounded-lg bg-cream/50">
                    {trackBundle.tracks.map((track) => (
                      <div
                        key={track.filename}
                        className="px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="text-xs font-mono tabular-nums text-taupe">
                            {String(track.index).padStart(2, '0')}
                          </span>
                          <span className="text-xs font-medium text-ink truncate">
                            {track.title}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-taupe shrink-0">
                            {formatDuration(track.durationSeconds)}
                          </span>
                        </div>
                        <a
                          href={track.downloadUrl}
                          download={track.filename}
                          className="px-2.5 py-1 rounded-md border border-stone bg-alabaster text-ink text-xs font-medium hover:border-terracotta transition-colors inline-flex items-center gap-1 shrink-0"
                        >
                          <Download className="w-3 h-3" />
                          <span>{dict.exportTrackMp3Btn}</span>
                        </a>
                      </div>
                    ))}
                  </div>

                  {/* Private Podcast RSS Feed Card */}
                  <div className="bg-parchment/70 border border-stone rounded-lg p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <Rss className="w-3.5 h-3.5 text-terracotta shrink-0" />
                      <span>{dict.rssTitle}</span>
                    </div>
                    <p className="text-xs text-taupe leading-relaxed">{dict.rssSubtitle}</p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={fullRssUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label={dict.rssTitle}
                        className="flex-1 min-w-0 px-2.5 py-1.5 bg-alabaster border border-stone rounded-md text-[11px] font-mono text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void handleCopyRssUrl();
                        }}
                        className="px-3 py-1.5 bg-alabaster border border-stone rounded-md text-xs font-semibold text-ink hover:border-terracotta transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        {rssCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-sage" />
                            <span>{dict.rssCopiedBtn}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>{dict.rssCopyBtn}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              <p className="text-[11px] text-taupe leading-relaxed">{dict.spotifyYotoTip}</p>
            </div>
          </div>
        </section>
      )}

      <BetaUnlockModal
        open={modalMode !== null}
        dict={dict}
        itemTitle={
          modalMode === 'playlist'
            ? `Playlist ${effectiveChildName}`
            : selectedResolvedTitle
        }
        childName={effectiveChildName}
        isPlaylist={modalMode === 'playlist'}
        estimatedSeconds={
          modalMode === 'playlist'
            ? playlistDuration ?? totalPlaylistSeconds
            : singleDuration ?? (selectedStory?.estimatedSeconds || 60)
        }
        audioUrl={modalMode === 'playlist' ? playlistAudioUrl : singleAudioUrl}
        isPreparing={modalMode === 'playlist' ? isPreparingPlaylist : isPreparingSingle}
        error={modalMode === 'playlist' ? playlistError : singleError}
        onConfirmDownload={async () => {
          if (modalMode === 'playlist') {
            const url = await preparePlaylistAudio();
            if (url) triggerDownload(url, `playlist-${effectiveChildName}`);
          } else {
            const url = await prepareSingleAudio();
            if (url) triggerDownload(url, selectedResolvedTitle);
          }
        }}
        onClose={() => setModalMode(null)}
      />
    </div>
  );
}
