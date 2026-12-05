import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AGREEMENT_SNIPPETS_BY_LANG,
  BOUNDS,
  CREATOR_EMAIL,
  FIRST_FLOWER_STORY,
  LESSON_PRESETS,
  VOICE_OPTIONS,
  estimateReadingSeconds,
  formatDuration,
  inspectTemplate,
  isAuthorizedCreatorEmail,
  resolveStory,
  type ChildGender,
  type StoryLanguage,
  type StoryMood,
  type StoryPace,
  type VoiceName,
} from '../lib/frenchTemplate';
import type { StoryTemplateRecord } from '../lib/firestoreStore';
import { AudioPlayerDeck } from './AudioPlayerDeck';
import { ResolvedStoryPreview } from './ResolvedStoryPreview';

interface CreatorStudioViewProps {
  user: User | null;
  authReady: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onBackToParentSite: () => void;
  creatorStories: StoryTemplateRecord[];
  activeStory: StoryTemplateRecord | null;
  onSelectStory: (story: StoryTemplateRecord | null) => void;
  onSaveStory: (input: {
    id?: string;
    language: StoryLanguage;
    title: string;
    lessonTheme: string;
    parentSummary: string;
    mood: StoryMood;
    rawDraft: string;
    polishedTemplate: string;
    correctionNotes: string[];
    voiceName: VoiceName;
    pace: StoryPace;
    estimatedSeconds: number;
    isPolished: boolean;
    publishedStoryId?: string;
  }) => Promise<StoryTemplateRecord>;
  onPublishStory: (story: StoryTemplateRecord) => Promise<void>;
  onUnpublishStory: (story: StoryTemplateRecord) => Promise<void>;
  onDeleteStory: (story: StoryTemplateRecord) => Promise<void>;
  onSeedAndPublish: () => Promise<void>;
  isSeeding: boolean;
}

const SAMPLE_ROUGH_DRAFT_FR =
  'Ce matin enfant essaye de mettre ses chaussures tout seul mais les lacets sont difficiles. Il veut abandonner mais sa maman lui dit essaye encore doucement pas a pas. A la fin il reussit et il est tres content.';

export function CreatorStudioView({
  user,
  authReady,
  onSignIn,
  onSignOut,
  onBackToParentSite,
  creatorStories,
  activeStory,
  onSelectStory,
  onSaveStory,
  onPublishStory,
  onUnpublishStory,
  onDeleteStory,
  onSeedAndPublish,
  isSeeding,
}: CreatorStudioViewProps) {
  const isAuthorizedCreator =
    Boolean(user) &&
    Boolean(user?.emailVerified) &&
    isAuthorizedCreatorEmail(user?.email);

  const shouldPreloadFirstStory = !activeStory && creatorStories.length === 0;

  const [testChildName, setTestChildName] = useState('Dominique');
  const [testGender, setTestGender] = useState<ChildGender>('F');

  const [editingId, setEditingId] = useState<string | undefined>(activeStory?.id);
  const [publishedStoryId, setPublishedStoryId] = useState<string>(
    activeStory?.publishedStoryId || ''
  );
  const [language, setLanguage] = useState<StoryLanguage>(
    activeStory?.language || (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.language : 'fr')
  );
  const [mood, setMood] = useState<StoryMood>(
    activeStory?.mood || (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.mood : 'bedtime')
  );
  const [lessonHint, setLessonHint] = useState<string>('Persévérance');
  const [rawDraft, setRawDraft] = useState<string>(
    activeStory?.rawDraft || (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.rawDraft : '')
  );
  const [title, setTitle] = useState<string>(
    activeStory?.title || (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.title : '')
  );
  const [lessonTheme, setLessonTheme] = useState<string>(
    activeStory?.lessonTheme ||
      (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.lessonTheme : 'Persévérance')
  );
  const [parentSummary, setParentSummary] = useState<string>(
    activeStory?.parentSummary ||
      (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.parentSummary : '')
  );
  const [polishedTemplate, setPolishedTemplate] = useState<string>(
    activeStory?.polishedTemplate ||
      (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.polishedTemplate : '')
  );
  const [correctionNotes, setCorrectionNotes] = useState<string[]>(
    activeStory?.correctionNotes ||
      (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.correctionNotes : [])
  );
  const [registerSummary, setRegisterSummary] = useState<string>('');
  const [voiceName, setVoiceName] = useState<VoiceName>(
    activeStory?.voiceName || (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.voiceName : 'Kore')
  );
  const [pace, setPace] = useState<StoryPace>(
    activeStory?.pace || (shouldPreloadFirstStory ? FIRST_FLOWER_STORY.pace : 'gentle')
  );
  const [isPolished, setIsPolished] = useState<boolean>(
    activeStory ? Boolean(activeStory.isPolished) : shouldPreloadFirstStory
  );
  const [isDirtyAfterPolish, setIsDirtyAfterPolish] = useState<boolean>(false);

  const [isPolishing, setIsPolishing] = useState(false);
  const [polishError, setPolishError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const [audioCached, setAudioCached] = useState<boolean | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const templateTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const preload = !activeStory && creatorStories.length === 0;
    setEditingId(activeStory?.id);
    setPublishedStoryId(activeStory?.publishedStoryId || '');
    setLanguage(activeStory?.language || (preload ? FIRST_FLOWER_STORY.language : 'fr'));
    setMood(activeStory?.mood || (preload ? FIRST_FLOWER_STORY.mood : 'bedtime'));
    setRawDraft(activeStory?.rawDraft || (preload ? FIRST_FLOWER_STORY.rawDraft : ''));
    setTitle(activeStory?.title || (preload ? FIRST_FLOWER_STORY.title : ''));
    setLessonTheme(
      activeStory?.lessonTheme || (preload ? FIRST_FLOWER_STORY.lessonTheme : 'Persévérance')
    );
    setParentSummary(
      activeStory?.parentSummary || (preload ? FIRST_FLOWER_STORY.parentSummary : '')
    );
    setPolishedTemplate(
      activeStory?.polishedTemplate || (preload ? FIRST_FLOWER_STORY.polishedTemplate : '')
    );
    setCorrectionNotes(
      activeStory?.correctionNotes || (preload ? FIRST_FLOWER_STORY.correctionNotes : [])
    );
    setRegisterSummary('');
    setVoiceName(activeStory?.voiceName || (preload ? FIRST_FLOWER_STORY.voiceName : 'Kore'));
    setPace(activeStory?.pace || (preload ? FIRST_FLOWER_STORY.pace : 'gentle'));
    setIsPolished(activeStory ? Boolean(activeStory.isPolished) : preload);
    setIsDirtyAfterPolish(false);
    setPolishError(null);
    setActionNotice(null);
    setAudioUrl(null);
    setAudioDuration(null);
    setAudioCached(null);
    setAudioError(null);
  }, [activeStory, creatorStories.length]);

  useEffect(() => {
    setAudioUrl(null);
    setAudioCached(null);
  }, [testChildName, testGender, polishedTemplate, voiceName, pace, language]);

  const resolvedText = useMemo(
    () => resolveStory(polishedTemplate, testChildName, testGender, language),
    [polishedTemplate, testChildName, testGender, language]
  );

  const resolvedTitle = useMemo(
    () => resolveStory(title || 'Nouvelle histoire', testChildName, testGender, language),
    [title, testChildName, testGender, language]
  );

  const stats = useMemo(() => inspectTemplate(polishedTemplate), [polishedTemplate]);
  const estimatedSeconds = useMemo(
    () => estimateReadingSeconds(resolvedText, pace),
    [resolvedText, pace]
  );

  if (!authReady) {
    return <div className="py-16 text-center text-sm text-taupe">Vérification…</div>;
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-alabaster border border-stone rounded-xl p-8 text-center space-y-5 my-8">
        <div className="w-11 h-11 rounded-full bg-parchment border border-stone mx-auto flex items-center justify-center text-ink">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold text-ink">Espace Créateur réservé</h1>
          <p className="text-sm text-taupe leading-relaxed">
            La rédaction, la correction IA et la publication d’histoires sur le portail parents sont réservées au compte créateur autorisé ({CREATOR_EMAIL}).
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onSignIn}
            className="px-5 py-2.5 bg-terracotta text-white text-sm font-semibold rounded-lg hover:bg-terracotta-dark transition-colors"
          >
            Se connecter avec Google
          </button>
          <button
            type="button"
            onClick={onBackToParentSite}
            className="px-4 py-2.5 border border-stone rounded-lg text-sm font-medium text-ink hover:bg-parchment transition-colors"
          >
            Retour au site parents
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthorizedCreator) {
    return (
      <div className="max-w-lg mx-auto bg-alabaster border border-stone rounded-xl p-8 text-center space-y-5 my-8">
        <h1 className="text-2xl font-semibold text-ink">Accès non autorisé</h1>
        <p className="text-sm text-taupe leading-relaxed">
          Vous êtes connecté avec <strong>{user.email}</strong>. Seul le compte créateur{' '}
          <strong>{CREATOR_EMAIL}</strong> peut rédiger et publier des histoires.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSignOut}
            className="px-4 py-2 bg-ink text-cream text-xs font-semibold rounded-lg hover:bg-ink/90"
          >
            Changer de compte
          </button>
          <button
            type="button"
            onClick={onBackToParentSite}
            className="px-4 py-2 border border-stone rounded-lg text-xs font-medium text-ink hover:bg-parchment"
          >
            Retour au site parents
          </button>
        </div>
      </div>
    );
  }

  const runRefinementGate = async (sourceText: string, includeCurrentTitle: boolean) => {
    const cleanSource = sourceText.trim();
    if (!cleanSource) return;
    setIsPolishing(true);
    setPolishError(null);
    setActionNotice(null);

    try {
      const res = await fetch('/api/french/polish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draft: cleanSource.slice(0, BOUNDS.MAX_DRAFT_LEN),
          mood,
          language,
          existingTitle: includeCurrentTitle ? title.trim() : '',
          lessonHint: lessonHint.trim(),
        }),
      });

      const data = (await res.json()) as {
        title?: string;
        lessonTheme?: string;
        parentSummary?: string;
        polishedTemplate?: string;
        correctionNotes?: string[];
        registerSummary?: string;
        error?: string;
      };

      if (!res.ok || !data.polishedTemplate) {
        throw new Error(data.error || 'La correction IA a échoué.');
      }

      setTitle(data.title || 'Histoire douce');
      setLessonTheme(data.lessonTheme || lessonHint || 'Persévérance');
      setParentSummary(data.parentSummary || '');
      setPolishedTemplate(data.polishedTemplate);
      setCorrectionNotes(data.correctionNotes || []);
      setRegisterSummary(data.registerSummary || '');
      setIsPolished(true);
      setIsDirtyAfterPolish(false);
    } catch (err) {
      setPolishError(err instanceof Error ? err.message : 'Erreur de correction.');
    } finally {
      setIsPolishing(false);
    }
  };

  const insertTokenAtCursor = (token: string) => {
    const el = templateTextareaRef.current;
    if (!el) {
      setPolishedTemplate((prev) => `${prev}${prev ? ' ' : ''}${token}`);
      setIsDirtyAfterPolish(true);
      return;
    }
    const start = el.selectionStart ?? polishedTemplate.length;
    const end = el.selectionEnd ?? polishedTemplate.length;
    const next = polishedTemplate.slice(0, start) + token + polishedTemplate.slice(end);
    setPolishedTemplate(next);
    setIsDirtyAfterPolish(true);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const canSaveOrPublish = Boolean(polishedTemplate.trim()) && isPolished && !isDirtyAfterPolish;

  const handleSaveDraft = async (): Promise<StoryTemplateRecord | null> => {
    if (!canSaveOrPublish) return null;
    setIsSaving(true);
    setActionNotice(null);
    try {
      const saved = await onSaveStory({
        id: editingId,
        language,
        title: title.trim() || 'Histoire douce',
        lessonTheme: lessonTheme.trim() || lessonHint.trim() || 'Persévérance',
        parentSummary: parentSummary.trim() || polishedTemplate.trim().slice(0, 180),
        mood,
        rawDraft: rawDraft.trim() || polishedTemplate.trim(),
        polishedTemplate: polishedTemplate.trim(),
        correctionNotes,
        voiceName,
        pace,
        estimatedSeconds,
        isPolished: true,
        publishedStoryId,
      });
      setEditingId(saved.id);
      setPublishedStoryId(saved.publishedStoryId);
      setActionNotice('Brouillon enregistré dans votre espace créateur.');
      return saved;
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!canSaveOrPublish) return;
    setIsPublishing(true);
    setActionNotice(null);
    try {
      const saved = await handleSaveDraft();
      if (saved) {
        await onPublishStory(saved);
        setPublishedStoryId(saved.publishedStoryId || saved.id);
        setActionNotice('Histoire publiée sur le site parents !');
      }
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSynthesizePreview = async () => {
    if (!resolvedText.trim() || !canSaveOrPublish) return;
    setIsSynthesizing(true);
    setAudioError(null);
    try {
      const res = await fetch('/api/tts/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: resolvedText,
          voiceName,
          pace,
          language,
        }),
      });
      const data = (await res.json()) as {
        audioUrl?: string;
        durationSeconds?: number;
        cached?: boolean;
        error?: string;
      };
      if (!res.ok || !data.audioUrl) {
        throw new Error(data.error || 'Synthèse MP3 échouée.');
      }
      setAudioUrl(data.audioUrl);
      setAudioDuration(data.durationSeconds ?? estimatedSeconds);
      setAudioCached(Boolean(data.cached));
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Erreur audio.');
    } finally {
      setIsSynthesizing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Creator Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-stone">
        <div>
          <div className="text-xs text-sage font-semibold">
            Espace Créateur · Connecté ({user.email})
          </div>
          <h1 className="text-2xl font-semibold text-ink mt-0.5">
            Atelier d’écriture & Publication
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {creatorStories.length === 0 ? (
            <button
              type="button"
              onClick={onSeedAndPublish}
              disabled={isSeeding}
              className="px-3.5 py-2 bg-parchment border border-stone rounded-lg text-xs font-semibold text-ink hover:border-terracotta transition-colors inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-terracotta" />
              <span>{isSeeding ? 'Publication…' : 'Publier ma première histoire (+ exemple)'}</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onSignOut}
            className="px-3.5 py-2 border border-stone rounded-lg text-xs font-medium text-taupe hover:text-ink inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Déconnexion</span>
          </button>
        </div>
      </div>

      {/* Saved Creator Drafts Bar */}
      {creatorStories.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-taupe mr-1">Mes histoires :</span>
          {creatorStories.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onSelectStory(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                editingId === st.id
                  ? 'bg-alabaster border-terracotta text-ink font-semibold'
                  : 'bg-parchment border-stone text-taupe hover:text-ink'
              }`}
            >
              {st.title.replace(/\{\{child_name\}\}/gi, '…')} ·{' '}
              {st.publishedStoryId ? 'Publiée' : 'Brouillon'}
            </button>
          ))}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Step 1: Imperfect French Draft */}
          <section className="bg-alabaster border border-stone rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-ink">
                  01. Saisie de votre histoire (français imparfait accepté)
                </h2>
                <p className="text-xs text-taupe mt-1">
                  Écrivez librement vos idées ou un brouillon imparfait. L’IA corrige la grammaire, améliore la fluidité orale et adapte le texte aux 2–4 ans.
                </p>
              </div>
              {!rawDraft.trim() ? (
                <button
                  type="button"
                  onClick={() => setRawDraft(SAMPLE_ROUGH_DRAFT_FR)}
                  className="text-xs font-semibold text-terracotta hover:underline whitespace-nowrap shrink-0"
                >
                  Exemple de brouillon imparfait
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-ink">Langue de l’histoire</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-parchment rounded-lg">
                  {(
                    [
                      { id: 'fr', label: 'Français' },
                      { id: 'en', label: 'English' },
                      { id: 'zh', label: '中文' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLanguage(item.id)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                        language === item.id
                          ? 'bg-alabaster text-ink shadow-xs'
                          : 'text-taupe hover:text-ink'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-ink">Ambiance</span>
                <div className="grid grid-cols-3 gap-1 p-1 bg-parchment rounded-lg">
                  {(
                    [
                      { id: 'bedtime', label: 'Soir' },
                      { id: 'morning', label: 'Matin' },
                      { id: 'adventure', label: 'Aventure' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setMood(item.id)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                        mood === item.id
                          ? 'bg-alabaster text-ink shadow-xs'
                          : 'text-taupe hover:text-ink'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="creator-lesson-hint" className="text-xs font-semibold text-ink">
                  Leçon de vie souhaitée (ténacité, résilience…)
                </label>
                <span className="text-xs text-taupe">L’IA générera aussi le petit sommaire parents</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LESSON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setLessonHint(preset)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                      lessonHint === preset
                        ? 'bg-alabaster border-terracotta text-ink'
                        : 'bg-parchment border-stone text-taupe hover:text-ink'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                id="creator-lesson-hint"
                type="text"
                maxLength={BOUNDS.MAX_LESSON_LEN}
                value={lessonHint}
                onChange={(e) => setLessonHint(e.target.value)}
                placeholder="Ex. : Faire des choses difficiles pas à pas"
                className="w-full px-3.5 py-2 bg-cream border border-stone rounded-lg text-sm text-ink focus:outline-none focus:border-terracotta"
              />
            </div>

            <textarea
              rows={4}
              maxLength={BOUNDS.MAX_DRAFT_LEN}
              value={rawDraft}
              onChange={(e) => setRawDraft(e.target.value)}
              placeholder="Tapez ici votre histoire en français imparfait (ex. : « Ce soir Leo il regarde lune par fenetre et il a sommeil… »)"
              className="w-full px-4 py-3 bg-cream border border-stone rounded-lg text-sm text-ink leading-relaxed placeholder:text-taupe/70 focus:outline-none focus:border-terracotta"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-taupe tabular-nums">
                {rawDraft.length} / {BOUNDS.MAX_DRAFT_LEN} caractères
              </span>

              <button
                type="button"
                onClick={() => runRefinementGate(rawDraft, false)}
                disabled={!rawDraft.trim() || isPolishing}
                className="px-4 py-2.5 bg-terracotta text-white text-xs font-semibold rounded-lg hover:bg-terracotta-dark disabled:opacity-45 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                {isPolishing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Correction & adaptation…</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>Corriger & adapter (2–4 ans)</span>
                  </>
                )}
              </button>
            </div>

            {polishError ? (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {polishError}
              </div>
            ) : null}
          </section>

          {/* Step 2: Editable Template & Publish Controls */}
          <section className="bg-alabaster border border-stone rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone pb-4">
              <div>
                <h2 className="text-xl font-semibold text-ink">
                  02. Modèle éditable & Publication
                </h2>
                <p className="text-xs text-taupe mt-0.5">
                  {stats.wordCount} mots · ~{formatDuration(estimatedSeconds)} ·{' '}
                  {stats.childNameCount} prénoms · {stats.agreementCount} accords
                </p>
              </div>

              {isDirtyAfterPolish && polishedTemplate.trim() ? (
                <button
                  type="button"
                  onClick={() => runRefinementGate(polishedTemplate, true)}
                  disabled={isPolishing}
                  className="px-3.5 py-2 bg-terracotta text-white text-xs font-semibold rounded-lg hover:bg-terracotta-dark disabled:opacity-50 transition-colors inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isPolishing ? 'animate-spin' : ''}`} />
                  <span>Re-vérifier le texte</span>
                </button>
              ) : null}
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="creator-title" className="block text-xs font-semibold text-ink">
                  Titre (accepte {'{{child_name}}'})
                </label>
                <input
                  id="creator-title"
                  type="text"
                  maxLength={BOUNDS.MAX_TITLE_LEN}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (isPolished) setIsDirtyAfterPolish(true);
                  }}
                  placeholder="Le petit nuage de {{child_name}}"
                  className="w-full px-3.5 py-2 bg-cream border border-stone rounded-lg text-sm text-ink focus:outline-none focus:border-terracotta"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-4 space-y-1.5">
                  <label htmlFor="creator-lesson-theme" className="block text-xs font-semibold text-ink">
                    Leçon mise en avant
                  </label>
                  <input
                    id="creator-lesson-theme"
                    type="text"
                    maxLength={BOUNDS.MAX_LESSON_LEN}
                    value={lessonTheme}
                    onChange={(e) => setLessonTheme(e.target.value)}
                    placeholder="Persévérance"
                    className="w-full px-3.5 py-2 bg-cream border border-stone rounded-lg text-sm text-ink focus:outline-none focus:border-terracotta"
                  />
                </div>
                <div className="md:col-span-8 space-y-1.5">
                  <label htmlFor="creator-parent-summary" className="block text-xs font-semibold text-ink">
                    Petit sommaire pour les parents
                  </label>
                  <textarea
                    id="creator-parent-summary"
                    rows={2}
                    maxLength={BOUNDS.MAX_SUMMARY_LEN}
                    value={parentSummary}
                    onChange={(e) => setParentSummary(e.target.value)}
                    placeholder="Court résumé de l’histoire et de la valeur transmise (ex. : {{child_name}} apprend qu’on peut réussir les choses difficiles en avançant pas à pas)."
                    className="w-full px-3.5 py-2 bg-cream border border-stone rounded-lg text-sm text-ink leading-relaxed focus:outline-none focus:border-terracotta"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-ink">
                  Insérer une variable dynamique
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {AGREEMENT_SNIPPETS_BY_LANG[language].map((snippet) => (
                    <button
                      key={snippet.token}
                      type="button"
                      onClick={() => insertTokenAtCursor(snippet.token)}
                      className="px-2.5 py-1 bg-parchment border border-stone rounded-md text-xs font-medium text-ink hover:border-terracotta transition-colors"
                    >
                      + {snippet.label}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                ref={templateTextareaRef}
                rows={8}
                maxLength={BOUNDS.MAX_TEMPLATE_LEN}
                value={polishedTemplate}
                onChange={(e) => {
                  setPolishedTemplate(e.target.value);
                  if (isPolished) setIsDirtyAfterPolish(true);
                }}
                placeholder="Le texte corrigé et adapté pour les tout-petits apparaîtra ici…"
                className="w-full px-4 py-3 bg-cream border border-stone rounded-lg text-sm font-mono text-ink leading-relaxed focus:outline-none focus:border-terracotta"
              />

              {isDirtyAfterPolish ? (
                <div className="text-xs text-terracotta bg-parchment border border-stone rounded-lg px-3.5 py-2.5">
                  Modification manuelle détectée : cliquez sur <strong>Re-vérifier le texte</strong> avant d’enregistrer ou de publier sur le site parents.
                </div>
              ) : null}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="creator-voice" className="block text-xs font-semibold text-ink">
                    Voix de narration
                  </label>
                  <select
                    id="creator-voice"
                    value={voiceName}
                    onChange={(e) => setVoiceName(e.target.value as VoiceName)}
                    className="w-full px-3 py-2 bg-cream border border-stone rounded-lg text-sm text-ink focus:outline-none focus:border-terracotta"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-ink">Rythme</span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-parchment rounded-lg">
                    {(
                      [
                        { id: 'gentle', label: 'Doux' },
                        { id: 'normal', label: 'Normal' },
                        { id: 'lively', label: 'Enjoué' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPace(p.id)}
                        className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                          pace === p.id
                            ? 'bg-alabaster text-ink shadow-xs'
                            : 'text-taupe hover:text-ink'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {actionNotice ? (
                <div className="text-xs text-sage font-medium inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{actionNotice}</span>
                </div>
              ) : null}

              <div className="pt-3 border-t border-stone flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    disabled={!canSaveOrPublish || isSaving}
                    className="px-4 py-2 border border-stone bg-parchment text-ink text-xs font-semibold rounded-lg hover:border-terracotta disabled:opacity-45 transition-colors inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Enregistrement…' : 'Enregistrer brouillon'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePublish}
                    disabled={!canSaveOrPublish || isPublishing}
                    className="px-4 py-2 bg-terracotta text-white text-xs font-semibold rounded-lg hover:bg-terracotta-dark disabled:opacity-45 transition-colors inline-flex items-center gap-1.5"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>
                      {isPublishing
                        ? 'Publication…'
                        : publishedStoryId
                        ? 'Mettre à jour sur le site parents'
                        : 'Publier sur le site parents'}
                    </span>
                  </button>
                </div>

                {activeStory ? (
                  <div className="flex items-center gap-2">
                    {publishedStoryId ? (
                      <button
                        type="button"
                        onClick={() => onUnpublishStory(activeStory)}
                        className="text-xs font-medium text-taupe hover:text-ink"
                      >
                        Dépublier
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onDeleteStory(activeStory)}
                      aria-label="Supprimer l’histoire"
                      className="p-2 border border-stone rounded-lg text-taupe hover:text-red-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            {correctionNotes.length > 0 ? (
              <div className="border-t border-stone pt-4 space-y-2">
                <div className="text-xs font-semibold text-ink">
                  Améliorations linguistiques (2–4 ans)
                </div>
                {registerSummary ? <p className="text-xs text-taupe">{registerSummary}</p> : null}
                <ul className="space-y-1 text-xs text-taupe list-disc pl-4">
                  {correctionNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>

        {/* Right Column: Creator Test Sandbox */}
        <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
          <div className="bg-alabaster border border-stone rounded-xl p-5 space-y-3">
            <div className="text-xs font-semibold text-ink">
              Test rapide avec un prénom d’enfant
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={testChildName}
                onChange={(e) => setTestChildName(e.target.value)}
                placeholder="Léo, Éléa…"
                className="px-3 py-2 bg-cream border border-stone rounded-lg text-xs text-ink focus:outline-none focus:border-terracotta"
              />
              <div className="grid grid-cols-2 gap-1 p-1 bg-parchment rounded-lg">
                <button
                  type="button"
                  onClick={() => setTestGender('M')}
                  className={`text-xs font-semibold rounded-md ${
                    testGender === 'M' ? 'bg-alabaster text-ink shadow-xs' : 'text-taupe'
                  }`}
                >
                  Garçon
                </button>
                <button
                  type="button"
                  onClick={() => setTestGender('F')}
                  className={`text-xs font-semibold rounded-md ${
                    testGender === 'F' ? 'bg-alabaster text-ink shadow-xs' : 'text-taupe'
                  }`}
                >
                  Fille
                </button>
              </div>
            </div>
          </div>

          <AudioPlayerDeck
            title={resolvedTitle}
            subtitle={`Voix : ${voiceName} · ${pace}`}
            audioUrl={audioUrl}
            durationSeconds={audioDuration}
            isGenerating={isSynthesizing}
            cachedHit={audioCached}
            error={audioError}
            onGenerate={handleSynthesizePreview}
            canGenerate={canSaveOrPublish}
            generateLabel="Tester l’audio MP3"
            childName={testChildName || 'Léo'}
          />

          <ResolvedStoryPreview
            titleTemplate={title}
            bodyTemplate={polishedTemplate}
            childName={testChildName || 'Léo'}
            gender={testGender}
            isPolished={isPolished}
            isDirtyAfterPolish={isDirtyAfterPolish}
          />
        </div>
      </div>
    </div>
  );
}
