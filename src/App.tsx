import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Plus } from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  BUILTIN_STARTER_STORIES,
  deleteCreatorStory,
  ensureUserProfile,
  fetchCreatorWorkspace,
  fetchPublishedStories,
  publishStoryToCatalog,
  saveStoryTemplate,
  seedAndPublishStarterStories,
  unpublishStoryFromCatalog,
  type PublishedStoryRecord,
  type StoryTemplateRecord,
} from './lib/firestoreStore';
import {
  isAuthorizedCreatorEmail,
  type StoryLanguage,
  type StoryMood,
  type StoryPace,
  type VoiceName,
} from './lib/frenchTemplate';
import { DICTIONARIES } from './lib/i18n';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParentPortalView } from './components/ParentPortalView';
import { CreatorStudioView } from './components/CreatorStudioView';

type AppRoute = 'stories' | 'playlist' | 'creator';

function AtelierApp() {
  const [route, setRoute] = useState<AppRoute>('stories');
  const [uiLang, setUiLang] = useState<StoryLanguage>('fr');
  const dict = DICTIONARIES[uiLang];

  // Public published catalog (loaded without login)
  const [publishedStories, setPublishedStories] = useState<PublishedStoryRecord[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Parent custom playlist selection (localStorage backed)
  const [playlistIds, setPlaylistIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('contine_parent_playlist');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('contine_parent_playlist', JSON.stringify(playlistIds));
    } catch {
      // Ignore storage errors
    }
  }, [playlistIds]);

  // Creator auth & workspace state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [creatorStories, setCreatorStories] = useState<StoryTemplateRecord[]>([]);
  const [activeCreatorStory, setActiveCreatorStory] = useState<StoryTemplateRecord | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);

  const loadPublicCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const items = await fetchPublishedStories();
      setPublishedStories(items);
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Impossible de charger le catalogue public.'
      );
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadPublicCatalog();
  }, [loadPublicCatalog]);

  const loadCreatorData = useCallback(async (firebaseUser: User) => {
    if (
      !firebaseUser.emailVerified ||
      !isAuthorizedCreatorEmail(firebaseUser.email)
    ) {
      setCreatorStories([]);
      setActiveCreatorStory(null);
      return;
    }
    try {
      await ensureUserProfile(firebaseUser);
      const workspace = await fetchCreatorWorkspace(firebaseUser.uid);
      setCreatorStories(workspace.stories);
      if (workspace.stories.length > 0 && !activeCreatorStory) {
        setActiveCreatorStory(workspace.stories[0]);
      }
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Impossible de charger les brouillons créateur.'
      );
    }
  }, [activeCreatorStory]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void loadCreatorData(firebaseUser);
      } else {
        setCreatorStories([]);
        setActiveCreatorStory(null);
      }
    });
    return unsubscribe;
  }, [loadCreatorData]);

  const handleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleAddToPlaylist = (storyId: string) => {
    setPlaylistIds((prev) => {
      if (prev.includes(storyId)) return prev;
      return [...prev, storyId].slice(0, 25);
    });
  };

  const handleRemoveFromPlaylist = (index: number) => {
    setPlaylistIds((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleMovePlaylistItem = (index: number, delta: -1 | 1) => {
    setPlaylistIds((prev) => {
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleSaveCreatorStory = async (input: {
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
  }) => {
    if (!user) throw new Error('Non connecté.');
    const saved = await saveStoryTemplate(user.uid, input);
    setCreatorStories((prev) => {
      const exists = prev.some((s) => s.id === saved.id);
      return exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...prev];
    });
    setActiveCreatorStory(saved);
    return saved;
  };

  const handlePublishStory = async (story: StoryTemplateRecord) => {
    if (!user) return;
    const { story: updatedStory, published } = await publishStoryToCatalog(user.uid, story);
    setCreatorStories((prev) =>
      prev.map((s) => (s.id === updatedStory.id ? updatedStory : s))
    );
    setActiveCreatorStory(updatedStory);
    setPublishedStories((prev) => {
      const exists = prev.some((p) => p.id === published.id);
      return exists ? prev.map((p) => (p.id === published.id ? published : p)) : [published, ...prev];
    });
  };

  const handleUnpublishStory = async (story: StoryTemplateRecord) => {
    if (!user) return;
    const oldPubId = story.publishedStoryId;
    const updatedStory = await unpublishStoryFromCatalog(user.uid, story);
    setCreatorStories((prev) =>
      prev.map((s) => (s.id === updatedStory.id ? updatedStory : s))
    );
    setActiveCreatorStory(updatedStory);
    if (oldPubId) {
      setPublishedStories((prev) => prev.filter((p) => p.id !== oldPubId));
    }
  };

  const handleDeleteCreatorStory = async (story: StoryTemplateRecord) => {
    if (!user) return;
    const oldPubId = story.publishedStoryId;
    await deleteCreatorStory(user.uid, story);
    setCreatorStories((prev) => prev.filter((s) => s.id !== story.id));
    if (activeCreatorStory?.id === story.id) {
      setActiveCreatorStory(null);
    }
    if (oldPubId) {
      setPublishedStories((prev) => prev.filter((p) => p.id !== oldPubId));
    }
  };

  const handleSeedAndPublish = async () => {
    if (!user) return;
    setIsSeeding(true);
    try {
      await seedAndPublishStarterStories(user.uid);
      await Promise.all([loadCreatorData(user), loadPublicCatalog()]);
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream text-ink flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-stone bg-cream/95 sticky top-0 z-20">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setRoute('stories');
            }}
            className="inline-flex items-center whitespace-nowrap shrink-0"
          >
            <img
              src="/src/assets/images/tinypod-tales-logo-horizontal.svg"
              alt={dict.brand}
              className="h-11 w-auto"
            />
          </a>

          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-taupe"
          >
            {(
              [
                { id: 'stories', label: dict.navStories },
                { id: 'playlist', label: dict.navPlaylist },
                { id: 'creator', label: dict.navCreator },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  route === item.id
                    ? 'text-ink border-terracotta font-semibold'
                    : 'border-transparent hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="shrink-0">
            {route === 'creator' && user ? (
              <button
                type="button"
                onClick={() => setActiveCreatorStory(null)}
                className="px-4 py-2 bg-terracotta text-white text-xs font-semibold rounded-lg hover:bg-terracotta-dark transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nouvelle histoire</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRoute('playlist')}
                className="px-4 py-2 bg-terracotta text-white text-xs font-semibold rounded-lg hover:bg-terracotta-dark transition-colors whitespace-nowrap shrink-0"
              >
                {dict.navPlaylist} ({playlistIds.length})
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation strip */}
        <div className="md:hidden border-t border-stone px-6 py-2 flex items-center justify-between gap-2 bg-parchment/50">
          {(
            [
              { id: 'stories', label: dict.navStories },
              { id: 'playlist', label: dict.navPlaylist },
              { id: 'creator', label: dict.navCreator },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRoute(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                route === item.id ? 'bg-alabaster text-ink shadow-xs' : 'text-taupe'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-8">
        {catalogError ? (
          <div className="mb-6 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            {catalogError}
          </div>
        ) : null}

        {route === 'creator' ? (
          <CreatorStudioView
            user={user}
            authReady={authReady}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onBackToParentSite={() => setRoute('stories')}
            creatorStories={creatorStories}
            activeStory={activeCreatorStory}
            onSelectStory={setActiveCreatorStory}
            onSaveStory={handleSaveCreatorStory}
            onPublishStory={handlePublishStory}
            onUnpublishStory={handleUnpublishStory}
            onDeleteStory={handleDeleteCreatorStory}
            onSeedAndPublish={handleSeedAndPublish}
            isSeeding={isSeeding}
          />
        ) : (
          <ParentPortalView
            publishedStories={
              publishedStories.length > 0 ? publishedStories : BUILTIN_STARTER_STORIES
            }
            loadingCatalog={loadingCatalog}
            uiLang={uiLang}
            onChangeUiLang={setUiLang}
            activeSection={route === 'playlist' ? 'playlist' : 'stories'}
            onChangeSection={(sec) => setRoute(sec)}
            playlistIds={playlistIds}
            onAddToPlaylist={handleAddToPlaylist}
            onRemoveFromPlaylist={handleRemoveFromPlaylist}
            onMovePlaylistItem={handleMovePlaylistItem}
            onOpenCreatorStudio={() => setRoute('creator')}
          />
        )}
      </main>

      <footer className="border-t border-stone mt-12">
        <div className="max-w-[1200px] mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-taupe">
          <span>{dict.footerLeft}</span>
          <span>{dict.footerRight}</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AtelierApp />
    </ErrorBoundary>
  );
}
