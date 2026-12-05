import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  getCachedAudio,
  getCachedTrackBundle,
  preparePlaylistTrackBundle,
  synthesizePlaylistMp3,
  synthesizeStoryMp3,
  type TtsLanguage,
  type TtsPace,
  type TtsVoiceName,
} from './server/ttsEngine.ts';
import {
  buildPodcastRssXml,
  prependId3v2Tags,
} from './server/exportUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const VALID_VOICES = new Set<TtsVoiceName>(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
const VALID_PACES = new Set<TtsPace>(['gentle', 'normal', 'lively']);
const VALID_MOODS = new Set(['bedtime', 'morning', 'adventure']);
const VALID_LANGS = new Set<TtsLanguage>(['fr', 'en', 'zh']);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API key error. Please check your key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: `Requested Gemini model unavailable: ${raw}`,
    };
  }
  return {
    status: 500,
    message: raw || 'Upstream AI request failed.',
  };
}

function getMoodInstructions(mood: string, language: TtsLanguage): string {
  if (language === 'en') {
    if (mood === 'bedtime') return 'Bedtime mood: calm, cozy, reassuring, sleepy rhythm.';
    if (mood === 'morning') return 'Morning mood: cheerful, bright, gentle curiosity.';
    return 'Gentle adventure mood: soft wonder, sensory discovery, zero scary moments.';
  }
  if (language === 'zh') {
    if (mood === 'bedtime') return '睡前氛围：温柔、安静、有安全感，适合哄睡。';
    if (mood === 'morning') return '清晨氛围：温暖、轻快、充满好奇心。';
    return '温柔小冒险：充满感官发现与善意，没有任何吓人情节。';
  }
  if (mood === 'bedtime') {
    return 'Atmosphère du coucher : calme, rassurante, douce, propice à l’endormissement (lune, doudou, couvertures, chuchotements).';
  }
  if (mood === 'morning') {
    return 'Atmosphère du matin : joyeuse, lumineuse, curieuse et douce (petits pas, oiseaux, jardin, rires légers).';
  }
  return 'Atmosphère de petite aventure : émerveillement doux, découverte sensorielle, zéro peur ni danger.';
}

function buildStoryPolishSystemPrompt(mood: string, language: TtsLanguage): string {
  if (language === 'en') {
    return `You are an expert children's book editor for toddlers aged 2 to 4.
Transform any rough English draft into fluid, warm, rhythmic read-aloud English suited for ages 2–4, emphasizing gentle life lessons like tenacity, resilience, patience, and believing "I can do hard things step by step":
1. Fix grammar, spelling, and punctuation.
2. Smooth phrasing for warm oral storytelling.
3. Toddler register (ages 2–4): short rhythmic sentences (6–12 words), concrete sensory language, gentle repetition, soft onomatopoeia (tap-tap, splash, shhh), zero scary themes. ${getMoodInstructions(mood, language)}
4. Dynamic placeholders: replace or introduce the protagonist's name with {{child_name}} (2–4 natural occurrences) and use {{he|she}}, {{He|She}}, {{his|her}}, {{him|her}} for every protagonist pronoun.
5. Lesson & Parent Summary: identify the core resilience/tenacity lesson (1–3 words) and write a 1–2 sentence parent summary (supporting {{child_name}} if helpful).
Return strict JSON matching the schema.`;
  }

  if (language === 'zh') {
    return `你是一位擅长为2至4岁幼儿创作绘本的资深童书编辑，擅长将“坚持、韧性、一步一步克服小困难”融入温柔的故事中。
请将输入的故事草稿润色成自然、温暖、适合大声朗读给2至4岁宝宝听的中文故事：
1. 修正语法、用词和标点。
2. 让句式更顺口、有节奏感、适合亲子朗读。
3. 幼儿语域（2-4岁）：短句为主，词汇具体温暖，加入轻柔的拟声词（咚咚、沙沙、呼呼），避免吓人或抽象情节。${getMoodInstructions(mood, language)}
4. 动态变量：用 {{child_name}} 替代主角名字（自然出现2至4次）。
5. 成长主题与家长简介：提炼 1 个简短主题词，并用 1–2 句话向家长概括故事内容和培养的能力。
严格按要求返回 JSON。`;
  }

  return `Tu es un auteur et éditeur expert en littérature jeunesse francophone pour les tout-petits de 2 à 4 ans, spécialisé dans les petites leçons de vie (ténacité, résilience, patience, « je peux faire des choses difficiles pas à pas »).
Ta mission est de transformer n'importe quel brouillon en français imparfait (fautes de grammaire, anglicismes, syntaxe maladroite ou phrases trop longues) en une courte histoire en français fluide, naturel, mélodieux et parfaitement adapté à des enfants de 2 à 4 ans.

Exécute systématiquement ces 5 étapes :
1. Correction grammaticale et orthographique : corrige tous les accords, conjugaisons, prépositions, accents et la ponctuation française.
2. Fluidité orale : réécris les tournures maladroites pour que le texte sonne chaleureux et naturel à voix haute.
3. Registre petite enfance (2-4 ans) & leçon douce :
   - Utilise des phrases courtes et rythmées (6 à 12 mots en moyenne).
   - Privilégie le présent de l'indicatif (ou un passé composé très simple). N'utilise JAMAIS le passé simple ni de tournures littéraires complexes.
   - Choisis un vocabulaire concret, sensoriel et affectueux, avec de légères répétitions et de douces onomatopées (toc-toc, plouf, chut, frrr).
   - Aucun élément effrayant, violent ou angoissant. Valorise avec douceur l'effort, l'essai et la fierté de réussir pas à pas.
   - ${getMoodInstructions(mood, 'fr')}
4. Système de variables dynamiques et d'accords de genre :
   - Remplace le prénom du protagoniste (ou introduis le protagoniste principal si le brouillon parle d'un enfant) par le jeton exact {{child_name}} (au moins 2 à 4 occurrences naturelles).
   - Pour TOUT pronom, déterminant ou adjectif qui dépend du genre de {{child_name}}, utilise la balise stricte {{masculin|féminin}}, par exemple : {{il|elle}}, {{Il|Elle}}, {{petit|petite}}, {{curieux|curieuse}}, {{content|contente}}, {{fatigué|fatiguée}}, {{endormi|endormie}}, {{un|une}}, {{prêt|prête}}, {{fier|fière}}.
   - N'écris pas « d'{{child_name}} » directement : écris « de {{child_name}} » pour que le moteur d'élision gère automatiquement les voyelles.
5. Thème de la leçon & Petit sommaire pour les parents :
   - Dégage un thème court (1 à 3 mots, ex. « Persévérance », « Résilience », « Faire des choses difficiles »).
   - Rédige un petit sommaire chaleureux et concis (1 à 2 phrases courtes, maximum 220 caractères) destiné aux parents expliquant ce que vit {{child_name}} et la leçon transmise.

Conserve toutes les scènes, la progression et les répétitions douces importantes du brouillon, en séparant chaque grande scène ou journée par un saut de ligne (\n\n) pour faciliter la lecture à voix haute.
Renvoie un JSON strict conforme au schéma demandé.`;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '1mb' }));

  // Mandatory Language Refinement Gate (FR now, EN & ZH supported)
  app.post('/api/french/polish', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const body = req.body as {
        draft?: unknown;
        mood?: unknown;
        language?: unknown;
        existingTitle?: unknown;
        lessonHint?: unknown;
      };

      const draft = typeof body.draft === 'string' ? body.draft.trim() : '';
      const mood = typeof body.mood === 'string' && VALID_MOODS.has(body.mood) ? body.mood : 'bedtime';
      const language: TtsLanguage =
        typeof body.language === 'string' && VALID_LANGS.has(body.language as TtsLanguage)
          ? (body.language as TtsLanguage)
          : 'fr';
      const existingTitle = typeof body.existingTitle === 'string' ? body.existingTitle.trim() : '';
      const lessonHint = typeof body.lessonHint === 'string' ? body.lessonHint.trim() : '';

      if (!draft || draft.length > 8000) {
        res.status(400).json({ error: 'Story draft must be between 1 and 8000 characters.' });
        return;
      }

      const systemInstruction = buildStoryPolishSystemPrompt(mood, language);
      const contextParts: string[] = [];
      if (existingTitle) contextParts.push(`Titre actuel (${language}) : ${existingTitle}`);
      if (lessonHint) contextParts.push(`Leçon souhaitée : ${lessonHint}`);
      const userPrompt =
        contextParts.length > 0
          ? `${contextParts.join('\n')}\n\nBrouillon à corriger et adapter :\n${draft}`
          : `Brouillon à corriger et adapter (${language}) :\n${draft}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: 'Short, warm storybook title (max 80 chars).',
              },
              lessonTheme: {
                type: Type.STRING,
                description: 'Short 1 to 3 word life-lesson label (e.g. Persévérance, Résilience, Courage doux).',
              },
              parentSummary: {
                type: Type.STRING,
                description: 'Concise 1 to 2 sentence summary for parents (strictly under 220 characters) explaining the story and the resilience/life lesson taught (may include {{child_name}} and {{m|f}}).',
              },
              polishedTemplate: {
                type: Type.STRING,
                description: 'Full corrected, toddler-appropriate story separated into paragraphs by double newlines (\\n\\n), with {{child_name}} and agreement tags.',
              },
              correctionNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 5 concise notes explaining key grammar, fluidity, and toddler-register improvements.',
              },
              registerSummary: {
                type: Type.STRING,
                description: 'One short sentence confirming age-2-4 tone and placeholder readiness.',
              },
            },
            required: [
              'title',
              'lessonTheme',
              'parentSummary',
              'polishedTemplate',
              'correctionNotes',
              'registerSummary',
            ],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        title?: string;
        lessonTheme?: string;
        parentSummary?: string;
        polishedTemplate?: string;
        correctionNotes?: string[];
        registerSummary?: string;
      };

      if (!parsed.polishedTemplate || !parsed.title) {
        res.status(502).json({ error: 'Model returned an incomplete story refinement response.' });
        return;
      }

      const rawSummary = String(
        parsed.parentSummary ||
          'Une histoire douce qui aide {{child_name}} à découvrir la persévérance pas à pas.'
      ).trim();
      const clippedSummary =
        rawSummary.length <= 280
          ? rawSummary
          : `${rawSummary.slice(0, 277).replace(/\s+\S*$/, '')}…`;

      res.json({
        title: parsed.title.slice(0, 120),
        lessonTheme: String(parsed.lessonTheme || lessonHint || 'Persévérance').slice(0, 60),
        parentSummary: clippedSummary,
        polishedTemplate: parsed.polishedTemplate.slice(0, 10000),
        correctionNotes: (Array.isArray(parsed.correctionNotes) ? parsed.correctionNotes : [])
          .slice(0, 8)
          .map((n) => String(n).slice(0, 240)),
        registerSummary: String(parsed.registerSummary || 'Polished for ages 2–4 with dynamic placeholders.'),
      });
    } catch (error) {
      const mapped = formatGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/tts/prepare', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const body = req.body as {
        text?: unknown;
        voiceName?: unknown;
        pace?: unknown;
        language?: unknown;
      };

      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const voiceName: TtsVoiceName =
        typeof body.voiceName === 'string' && VALID_VOICES.has(body.voiceName as TtsVoiceName)
          ? (body.voiceName as TtsVoiceName)
          : 'Kore';
      const pace: TtsPace =
        typeof body.pace === 'string' && VALID_PACES.has(body.pace as TtsPace)
          ? (body.pace as TtsPace)
          : 'gentle';
      const language: TtsLanguage =
        typeof body.language === 'string' && VALID_LANGS.has(body.language as TtsLanguage)
          ? (body.language as TtsLanguage)
          : 'fr';

      if (!text || text.length > 10000) {
        res.status(400).json({ error: 'Resolved story text must be between 1 and 10000 characters.' });
        return;
      }

      const { entry, cached } = await synthesizeStoryMp3(ttsAi, text, voiceName, pace, language);
      res.json({
        cacheKey: entry.cacheKey,
        durationSeconds: entry.durationSeconds,
        byteLength: entry.mp3.length,
        cached,
        audioUrl: `/api/tts/audio/${entry.cacheKey}`,
      });
    } catch (error) {
      const mapped = formatGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/tts/playlist/prepare', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const body = req.body as {
        tracks?: Array<{ text?: unknown; voiceName?: unknown; pace?: unknown; language?: unknown }>;
      };

      if (!Array.isArray(body.tracks) || body.tracks.length === 0 || body.tracks.length > 25) {
        res.status(400).json({ error: 'Playlist must contain between 1 and 25 tracks.' });
        return;
      }

      const sanitizedTracks = body.tracks.map((track) => {
        const text = typeof track.text === 'string' ? track.text.trim() : '';
        const voiceName: TtsVoiceName =
          typeof track.voiceName === 'string' && VALID_VOICES.has(track.voiceName as TtsVoiceName)
            ? (track.voiceName as TtsVoiceName)
            : 'Kore';
        const pace: TtsPace =
          typeof track.pace === 'string' && VALID_PACES.has(track.pace as TtsPace)
            ? (track.pace as TtsPace)
            : 'gentle';
        const language: TtsLanguage =
          typeof track.language === 'string' && VALID_LANGS.has(track.language as TtsLanguage)
            ? (track.language as TtsLanguage)
            : 'fr';
        return { text, voiceName, pace, language };
      });

      if (sanitizedTracks.some((t) => !t.text || t.text.length > 10000)) {
        res.status(400).json({ error: 'Each track must have non-empty text under 10000 characters.' });
        return;
      }

      const { entry, cached } = await synthesizePlaylistMp3(ttsAi, sanitizedTracks);
      res.json({
        cacheKey: entry.cacheKey,
        durationSeconds: entry.durationSeconds,
        byteLength: entry.mp3.length,
        cached,
        audioUrl: `/api/tts/audio/${entry.cacheKey}`,
      });
    } catch (error) {
      const mapped = formatGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/tts/playlist/tracks', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const body = req.body as {
        childName?: unknown;
        language?: unknown;
        tracks?: Array<{
          title?: unknown;
          description?: unknown;
          text?: unknown;
          voiceName?: unknown;
          pace?: unknown;
          language?: unknown;
        }>;
      };

      if (!Array.isArray(body.tracks) || body.tracks.length === 0 || body.tracks.length > 25) {
        res.status(400).json({ error: 'Playlist must contain between 1 and 25 tracks.' });
        return;
      }

      const childName =
        typeof body.childName === 'string' && body.childName.trim()
          ? body.childName.trim().slice(0, 40)
          : 'Léo';
      const language: TtsLanguage =
        typeof body.language === 'string' && VALID_LANGS.has(body.language as TtsLanguage)
          ? (body.language as TtsLanguage)
          : 'fr';

      const sanitizedTracks = body.tracks.map((track, idx) => {
        const text = typeof track.text === 'string' ? track.text.trim() : '';
        const title =
          typeof track.title === 'string' && track.title.trim()
            ? track.title.trim().slice(0, 120)
            : `Story ${idx + 1}`;
        const description =
          typeof track.description === 'string' ? track.description.trim().slice(0, 320) : '';
        const voiceName: TtsVoiceName =
          typeof track.voiceName === 'string' && VALID_VOICES.has(track.voiceName as TtsVoiceName)
            ? (track.voiceName as TtsVoiceName)
            : 'Kore';
        const pace: TtsPace =
          typeof track.pace === 'string' && VALID_PACES.has(track.pace as TtsPace)
            ? (track.pace as TtsPace)
            : 'gentle';
        const trackLang: TtsLanguage =
          typeof track.language === 'string' && VALID_LANGS.has(track.language as TtsLanguage)
            ? (track.language as TtsLanguage)
            : language;
        return { title, description, text, voiceName, pace, language: trackLang };
      });

      if (sanitizedTracks.some((t) => !t.text || t.text.length > 10000)) {
        res.status(400).json({ error: 'Each track must have non-empty text under 10000 characters.' });
        return;
      }

      const { bundle, cached } = await preparePlaylistTrackBundle(
        ttsAi,
        childName,
        language,
        sanitizedTracks
      );

      res.json({
        bundleId: bundle.bundleId,
        cached,
        totalDurationSeconds: bundle.totalDurationSeconds,
        zipFilename: bundle.zipFilename,
        zipUrl: `/api/tts/zip/${bundle.bundleId}`,
        rssUrl: `/api/podcast/feed/${bundle.bundleId}.xml`,
        tracks: bundle.tracks.map((t) => ({
          index: t.index,
          title: t.title,
          filename: t.filename,
          durationSeconds: t.durationSeconds,
          byteLength: t.byteLength,
          audioUrl: `/api/tts/audio/${t.cacheKey}.mp3`,
          downloadUrl: `/api/tts/audio/${t.cacheKey}.mp3?download=1&filename=${encodeURIComponent(
            t.filename
          )}`,
        })),
      });
    } catch (error) {
      const mapped = formatGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.get('/api/tts/zip/:bundleId', (req, res) => {
    const bundleId = req.params.bundleId;
    if (!/^[a-zA-Z0-9_-]+$/.test(bundleId)) {
      res.status(400).json({ error: 'Invalid bundle key.' });
      return;
    }

    const bundle = getCachedTrackBundle(bundleId);
    if (!bundle) {
      res.status(404).json({ error: 'Track bundle expired from cache. Please regenerate.' });
      return;
    }

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(bundle.zipBuffer.length));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${bundle.zipFilename.replace(/[^a-zA-Z0-9._-]/g, '-')}"`
    );
    res.end(bundle.zipBuffer);
  });

  app.get('/api/podcast/feed/:feedFile', (req, res) => {
    const rawParam = req.params.feedFile || '';
    const bundleId = rawParam.replace(/\.xml$/i, '');
    if (!/^[a-zA-Z0-9_-]+$/.test(bundleId)) {
      res.status(400).send('Invalid podcast feed key.');
      return;
    }

    const bundle = getCachedTrackBundle(bundleId);
    if (!bundle) {
      res.status(404).send('Private podcast feed expired from cache. Please regenerate it in TinyPod Tales.');
      return;
    }

    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
    const host = forwardedHost || req.headers.host || `localhost:${PORT}`;
    const proto = forwardedProto || (host.includes('localhost') || host.startsWith('127.') ? 'http' : 'https');
    const origin = (process.env.APP_URL || `${proto}://${host}`).replace(/\/+$/, '');

    const langTag = bundle.language === 'en' ? 'en' : bundle.language === 'zh' ? 'zh-cn' : 'fr';
    const feedTitle =
      bundle.language === 'en'
        ? `TinyPod Tales — ${bundle.childName}`
        : bundle.language === 'zh'
        ? `TinyPod Tales — ${bundle.childName} 的专属故事`
        : `TinyPod Tales — Les histoires de ${bundle.childName}`;
    const feedDescription =
      bundle.language === 'en'
        ? `Private personalized toddler audio stories for ${bundle.childName}. Ready for Yoto MYO podcasts, Apple Podcasts, and Pocket Casts.`
        : bundle.language === 'zh'
        ? `为 ${bundle.childName} 定制的私人幼儿有声故事播客源，支持 Yoto 与各类播客应用订阅。`
        : `Flux privé d'histoires audio personnalisées pour ${bundle.childName}, compatible Yoto (Podcasts), Apple Podcasts et Pocket Casts.`;

    const xml = buildPodcastRssXml({
      title: feedTitle,
      description: feedDescription,
      siteUrl: origin,
      feedUrl: `${origin}/api/podcast/feed/${bundle.bundleId}.xml`,
      coverImageUrl: `${origin}/src/assets/images/tinypod-tales-mascot-hero.jpg`,
      language: langTag,
      items: bundle.tracks.map((track) => ({
        guid: `tinypod-${bundle.bundleId}-${track.cacheKey}`,
        title: track.title,
        description: track.description,
        audioUrl: `${origin}/api/tts/audio/${track.cacheKey}.mp3`,
        byteLength: track.byteLength,
        durationSeconds: track.durationSeconds,
        pubDate: track.pubDate,
        episodeNumber: track.index,
      })),
    });

    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.end(xml);
  });

  app.get('/api/tts/audio/:cacheKey', (req, res) => {
    const rawKey = req.params.cacheKey || '';
    const cacheKey = rawKey.replace(/\.mp3$/i, '');
    if (!/^[a-zA-Z0-9_-]+$/.test(cacheKey)) {
      res.status(400).json({ error: 'Invalid audio key.' });
      return;
    }

    const entry = getCachedAudio(cacheKey);
    if (!entry) {
      res.status(404).json({ error: 'Audio track expired from cache. Please regenerate.' });
      return;
    }

    let mp3 = entry.mp3;
    const tagTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const tagChild = typeof req.query.childName === 'string' ? req.query.childName.trim() : '';
    if (tagTitle && !cacheKey.startsWith('tr_')) {
      mp3 = prependId3v2Tags(mp3, {
        title: tagTitle.slice(0, 120),
        artist: 'TinyPod Tales',
        album: tagChild ? `TinyPod Tales — ${tagChild.slice(0, 40)}` : 'TinyPod Tales',
      });
    }

    const total = mp3.length;
    const isDownload = req.query.download === '1';
    const rawName = typeof req.query.filename === 'string' ? req.query.filename : 'tinypod-tales';
    const safeFilename = rawName.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/\.mp3$/i, '') || 'tinypod-tales';

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    if (isDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.mp3"`);
    }

    const range = req.headers.range;
    if (range) {
      const match = /bytes=(\d+)-(\d*)/.exec(range);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
        if (start >= 0 && start < total && end >= start) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          res.end(mp3.subarray(start, end + 1));
          return;
        }
      }
    }

    res.setHeader('Content-Length', String(total));
    res.end(mp3);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`TinyPod Tales server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
