import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db } from './firebase';
import {
  BOUNDS,
  FIRST_FLOWER_STORY,
  SECOND_OCEAN_STORY,
  estimateReadingSeconds,
  resolveStory,
  type ChildGender,
  type StoryLanguage,
  type StoryMood,
  type StoryPace,
  type VoiceName,
} from './frenchTemplate';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface PublishedStoryRecord {
  id: string;
  creatorId: string;
  language: StoryLanguage;
  title: string;
  lessonTheme: string;
  parentSummary: string;
  mood: StoryMood;
  polishedTemplate: string;
  voiceName: VoiceName;
  pace: StoryPace;
  estimatedSeconds: number;
  isPublished: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  defaultChildId: string;
  defaultVoice: VoiceName;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ChildProfileRecord {
  id: string;
  ownerId: string;
  name: string;
  gender: ChildGender;
  preferredVoice: VoiceName;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StoryTemplateRecord {
  id: string;
  ownerId: string;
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
  publishedStoryId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PlaylistRecord {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  storyIds: string[];
  targetChildId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  return Date.now();
}

function parseLanguage(val: unknown): StoryLanguage {
  return val === 'en' || val === 'zh' ? val : 'fr';
}

function parseMood(val: unknown): StoryMood {
  return val === 'morning' || val === 'adventure' ? val : 'bedtime';
}

function parsePace(val: unknown): StoryPace {
  return val === 'normal' || val === 'lively' ? val : 'gentle';
}

export const BUILTIN_STARTER_STORY: PublishedStoryRecord = {
  id: 'starter-flower-story',
  creatorId: 'starter',
  language: FIRST_FLOWER_STORY.language,
  title: FIRST_FLOWER_STORY.title,
  lessonTheme: FIRST_FLOWER_STORY.lessonTheme,
  parentSummary: FIRST_FLOWER_STORY.parentSummary,
  mood: FIRST_FLOWER_STORY.mood,
  polishedTemplate: FIRST_FLOWER_STORY.polishedTemplate,
  voiceName: FIRST_FLOWER_STORY.voiceName,
  pace: FIRST_FLOWER_STORY.pace,
  estimatedSeconds: estimateReadingSeconds(
    resolveStory(FIRST_FLOWER_STORY.polishedTemplate, 'Dominique', 'F', 'fr'),
    FIRST_FLOWER_STORY.pace
  ),
  isPublished: true,
  createdAtMs: 0,
  updatedAtMs: 0,
};

export const BUILTIN_OCEAN_STORY: PublishedStoryRecord = {
  id: 'starter-ocean-story',
  creatorId: 'starter',
  language: SECOND_OCEAN_STORY.language,
  title: SECOND_OCEAN_STORY.title,
  lessonTheme: SECOND_OCEAN_STORY.lessonTheme,
  parentSummary: SECOND_OCEAN_STORY.parentSummary,
  mood: SECOND_OCEAN_STORY.mood,
  polishedTemplate: SECOND_OCEAN_STORY.polishedTemplate,
  voiceName: SECOND_OCEAN_STORY.voiceName,
  pace: SECOND_OCEAN_STORY.pace,
  estimatedSeconds: estimateReadingSeconds(
    resolveStory(SECOND_OCEAN_STORY.polishedTemplate, 'Léo', 'M', 'fr'),
    SECOND_OCEAN_STORY.pace
  ),
  isPublished: true,
  createdAtMs: 1,
  updatedAtMs: 1,
};

export const BUILTIN_STARTER_STORIES: PublishedStoryRecord[] = [
  BUILTIN_STARTER_STORY,
  BUILTIN_OCEAN_STORY,
];

export async function fetchPublishedStories(): Promise<PublishedStoryRecord[]> {
  const path = 'published_stories';
  try {
    const q = query(
      collection(db, path),
      where('isPublished', '==', true),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          creatorId: String(data.creatorId || ''),
          language: parseLanguage(data.language),
          title: String(data.title || 'Histoire douce'),
          lessonTheme: String(data.lessonTheme || 'Persévérance'),
          parentSummary: String(
            data.parentSummary ||
              'Une histoire douce qui aide {{child_name}} à croire en {{lui|elle}} pas à pas.'
          ),
          mood: parseMood(data.mood),
          polishedTemplate: String(data.polishedTemplate || ''),
          voiceName: (data.voiceName as VoiceName) || 'Kore',
          pace: parsePace(data.pace),
          estimatedSeconds: Number(data.estimatedSeconds || 60),
          isPublished: Boolean(data.isPublished),
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function ensureUserProfile(user: User): Promise<UserProfileRecord> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: String(data.uid || user.uid),
        displayName: String(data.displayName || user.displayName || 'Créateur'),
        defaultChildId: String(data.defaultChildId || ''),
        defaultVoice: (data.defaultVoice as VoiceName) || 'Kore',
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
      };
    }

    const displayName =
      (user.displayName || user.email?.split('@')[0] || 'Créateur')
        .trim()
        .slice(0, BOUNDS.MAX_DISPLAY_NAME_LEN) || 'Créateur';

    await setDoc(ref, {
      uid: user.uid,
      displayName,
      defaultChildId: '',
      defaultVoice: 'Kore',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid: user.uid,
      displayName,
      defaultChildId: '',
      defaultVoice: 'Kore',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCreatorWorkspace(uid: string): Promise<{
  stories: StoryTemplateRecord[];
  children: ChildProfileRecord[];
}> {
  const storiesPath = `users/${uid}/stories`;
  const childrenPath = `users/${uid}/children`;

  const [storySnap, childSnap] = await Promise.all([
    getDocs(query(collection(db, storiesPath), where('ownerId', '==', uid), limit(50))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, storiesPath)
    ),
    getDocs(query(collection(db, childrenPath), where('ownerId', '==', uid), limit(50))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, childrenPath)
    ),
  ]);

  const stories: StoryTemplateRecord[] = storySnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        language: parseLanguage(data.language),
        title: String(data.title || 'Sans titre'),
        lessonTheme: String(data.lessonTheme || 'Persévérance'),
        parentSummary: String(
          data.parentSummary ||
            'Une histoire douce qui aide {{child_name}} à persévérer pas à pas.'
        ),
        mood: parseMood(data.mood),
        rawDraft: String(data.rawDraft || ''),
        polishedTemplate: String(data.polishedTemplate || ''),
        correctionNotes: Array.isArray(data.correctionNotes)
          ? data.correctionNotes.map((n: unknown) => String(n))
          : [],
        voiceName: (data.voiceName as VoiceName) || 'Kore',
        pace: parsePace(data.pace),
        estimatedSeconds: Number(data.estimatedSeconds || 60),
        isPolished: Boolean(data.isPolished),
        publishedStoryId: String(data.publishedStoryId || ''),
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
      };
    })
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);

  const children: ChildProfileRecord[] = childSnap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        name: String(data.name || ''),
        gender: (data.gender === 'F' ? 'F' : 'M') as ChildGender,
        preferredVoice: (data.preferredVoice as VoiceName) || 'Kore',
        createdAtMs: tsToMs(data.createdAt),
        updatedAtMs: tsToMs(data.updatedAt),
      };
    })
    .sort((a, b) => a.createdAtMs - b.createdAtMs);

  return { stories, children };
}

export async function saveStoryTemplate(
  uid: string,
  input: {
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
  }
): Promise<StoryTemplateRecord> {
  const id = input.id || crypto.randomUUID();
  const path = `users/${uid}/stories/${id}`;

  const sanitized = {
    language: input.language,
    title: (input.title.trim() || 'Histoire douce').slice(0, BOUNDS.MAX_TITLE_LEN),
    lessonTheme: (input.lessonTheme.trim() || 'Persévérance').slice(0, BOUNDS.MAX_LESSON_LEN),
    parentSummary: (
      input.parentSummary.trim() ||
      'Une histoire douce pour montrer à {{child_name}} qu’{{il|elle}} peut réussir pas à pas.'
    ).slice(0, BOUNDS.MAX_SUMMARY_LEN),
    mood: input.mood,
    rawDraft: (input.rawDraft.trim() || input.polishedTemplate.trim()).slice(0, BOUNDS.MAX_DRAFT_LEN),
    polishedTemplate: input.polishedTemplate.trim().slice(0, BOUNDS.MAX_TEMPLATE_LEN),
    correctionNotes: input.correctionNotes
      .slice(0, BOUNDS.MAX_CORRECTION_NOTES)
      .map((n) => n.trim().slice(0, BOUNDS.MAX_NOTE_LEN))
      .filter(Boolean),
    voiceName: input.voiceName,
    pace: input.pace,
    estimatedSeconds: Math.max(15, Math.min(1800, Math.round(input.estimatedSeconds))),
    isPolished: Boolean(input.isPolished),
    publishedStoryId: (input.publishedStoryId || '').slice(0, 128),
  };

  try {
    if (input.id) {
      await updateDoc(doc(db, 'users', uid, 'stories', id), {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'stories', id), {
        ownerId: uid,
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      id,
      ownerId: uid,
      ...sanitized,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, input.id ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function publishStoryToCatalog(
  uid: string,
  story: StoryTemplateRecord
): Promise<{ story: StoryTemplateRecord; published: PublishedStoryRecord }> {
  const pubId = story.publishedStoryId || story.id;
  const pubPath = `published_stories/${pubId}`;
  const isUpdate = Boolean(story.publishedStoryId);

  const pubPayload = {
    language: story.language,
    title: story.title.slice(0, BOUNDS.MAX_TITLE_LEN),
    lessonTheme: (story.lessonTheme || 'Persévérance').slice(0, BOUNDS.MAX_LESSON_LEN),
    parentSummary: (
      story.parentSummary ||
      'Une histoire douce pour aider {{child_name}} à croire en ses efforts.'
    ).slice(0, BOUNDS.MAX_SUMMARY_LEN),
    mood: story.mood,
    polishedTemplate: story.polishedTemplate.slice(0, BOUNDS.MAX_TEMPLATE_LEN),
    voiceName: story.voiceName,
    pace: story.pace,
    estimatedSeconds: Math.max(15, Math.min(1800, Math.round(story.estimatedSeconds))),
    isPublished: true,
  };

  try {
    const existingSnap = isUpdate ? await getDoc(doc(db, 'published_stories', pubId)) : null;
    if (existingSnap?.exists()) {
      await updateDoc(doc(db, 'published_stories', pubId), {
        ...pubPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'published_stories', pubId), {
        creatorId: uid,
        ...pubPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (story.publishedStoryId !== pubId) {
      await updateDoc(doc(db, 'users', uid, 'stories', story.id), {
        publishedStoryId: pubId,
        updatedAt: serverTimestamp(),
      });
    }

    const updatedStory: StoryTemplateRecord = {
      ...story,
      publishedStoryId: pubId,
      updatedAtMs: Date.now(),
    };

    const published: PublishedStoryRecord = {
      id: pubId,
      creatorId: uid,
      ...pubPayload,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };

    return { story: updatedStory, published };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pubPath);
  }
}

export async function unpublishStoryFromCatalog(
  uid: string,
  story: StoryTemplateRecord
): Promise<StoryTemplateRecord> {
  const pubId = story.publishedStoryId;
  if (!pubId) return story;
  const pubPath = `published_stories/${pubId}`;
  try {
    await deleteDoc(doc(db, 'published_stories', pubId));
    await updateDoc(doc(db, 'users', uid, 'stories', story.id), {
      publishedStoryId: '',
      updatedAt: serverTimestamp(),
    });
    return {
      ...story,
      publishedStoryId: '',
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, pubPath);
  }
}

export async function deleteCreatorStory(
  uid: string,
  story: StoryTemplateRecord
): Promise<void> {
  const path = `users/${uid}/stories/${story.id}`;
  try {
    if (story.publishedStoryId) {
      await deleteDoc(doc(db, 'published_stories', story.publishedStoryId));
    }
    await deleteDoc(doc(db, 'users', uid, 'stories', story.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedAndPublishStarterStories(uid: string): Promise<void> {
  const flowerSeconds = estimateReadingSeconds(
    resolveStory(FIRST_FLOWER_STORY.polishedTemplate, 'Dominique', 'F', 'fr'),
    FIRST_FLOWER_STORY.pace
  );
  const oceanSeconds = estimateReadingSeconds(
    resolveStory(SECOND_OCEAN_STORY.polishedTemplate, 'Léo', 'M', 'fr'),
    SECOND_OCEAN_STORY.pace
  );

  const s2 = await saveStoryTemplate(uid, {
    language: 'fr',
    title: 'Les petits pas de {{child_name}} sous la lune',
    lessonTheme: 'Résilience',
    parentSummary:
      'Quand une journée a semblé fatigante ou compliquée, cette histoire apaise {{child_name}} et lui rappelle que chaque petit effort compte.',
    mood: 'bedtime',
    rawDraft:
      'Le soir enfant est fatigue apres une journee difficile. La lune rappelle que meme les petits pas aident a grandir.',
    polishedTemplate: `Le soir tombe doucement sur la chambre de {{child_name}}.

Aujourd'hui, certaines choses étaient un peu difficiles pour {{child_name}}.
La lune ronde brille à la fenêtre et chuchote doucement : « Tu as essayé de toutes tes forces, {{child_name}}. »

{{Il|Elle}} pose sa tête sur l'oreiller tout doux, {{blotti|blottie}} contre son doudou.
Demain, {{il|elle}} pourra encore essayer des choses nouvelles, un petit pas après l'autre. Chut… bonne nuit, {{child_name}}.`,
    correctionNotes: [
      'Ton apaisant au présent adapté au rituel du coucher pour les 2–4 ans.',
      'Accords {{Il|Elle}} et {{blotti|blottie}} intégrés avec la leçon de résilience.',
    ],
    voiceName: 'Kore',
    pace: 'gentle',
    estimatedSeconds: 46,
    isPolished: true,
  });

  const s3 = await saveStoryTemplate(uid, {
    language: SECOND_OCEAN_STORY.language,
    title: SECOND_OCEAN_STORY.title,
    lessonTheme: SECOND_OCEAN_STORY.lessonTheme,
    parentSummary: SECOND_OCEAN_STORY.parentSummary,
    mood: SECOND_OCEAN_STORY.mood,
    rawDraft: SECOND_OCEAN_STORY.rawDraft,
    polishedTemplate: SECOND_OCEAN_STORY.polishedTemplate,
    correctionNotes: SECOND_OCEAN_STORY.correctionNotes,
    voiceName: SECOND_OCEAN_STORY.voiceName,
    pace: SECOND_OCEAN_STORY.pace,
    estimatedSeconds: oceanSeconds,
    isPolished: true,
  });

  const s1 = await saveStoryTemplate(uid, {
    language: FIRST_FLOWER_STORY.language,
    title: FIRST_FLOWER_STORY.title,
    lessonTheme: FIRST_FLOWER_STORY.lessonTheme,
    parentSummary: FIRST_FLOWER_STORY.parentSummary,
    mood: FIRST_FLOWER_STORY.mood,
    rawDraft: FIRST_FLOWER_STORY.rawDraft,
    polishedTemplate: FIRST_FLOWER_STORY.polishedTemplate,
    correctionNotes: FIRST_FLOWER_STORY.correctionNotes,
    voiceName: FIRST_FLOWER_STORY.voiceName,
    pace: FIRST_FLOWER_STORY.pace,
    estimatedSeconds: flowerSeconds,
    isPolished: true,
  });

  await publishStoryToCatalog(uid, s2);
  await publishStoryToCatalog(uid, s3);
  await publishStoryToCatalog(uid, s1);
}
