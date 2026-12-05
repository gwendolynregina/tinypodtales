import { createHash } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { Mp3Encoder } from '@breezystack/lamejs';
import {
  buildStoreZip,
  prependId3v2Tags,
  slugifyAscii,
} from './exportUtils.ts';

export type TtsVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
export type TtsPace = 'gentle' | 'normal' | 'lively';
export type TtsLanguage = 'fr' | 'en' | 'zh';

const SAMPLE_RATE = 24000;
const MP3_KBPS = 128;
const MAX_CHUNK_CHARS = 360;
const MAX_CACHE_ENTRIES = 60;
const MAX_BUNDLE_ENTRIES = 25;
const MAX_CONCURRENCY = 2;

export interface CachedAudioEntry {
  cacheKey: string;
  mp3: Buffer;
  pcm: Int16Array;
  durationSeconds: number;
  createdAt: number;
}

const audioCache = new Map<string, CachedAudioEntry>();

function setCacheEntry(key: string, entry: CachedAudioEntry): void {
  if (audioCache.has(key)) {
    audioCache.delete(key);
  }
  audioCache.set(key, entry);
  while (audioCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (!oldestKey) break;
    audioCache.delete(oldestKey);
  }
}

export function getCachedAudio(cacheKey: string): CachedAudioEntry | undefined {
  const found = audioCache.get(cacheKey);
  if (!found) return undefined;
  audioCache.delete(cacheKey);
  audioCache.set(cacheKey, found);
  return found;
}

export function buildAudioCacheKey(
  text: string,
  voiceName: TtsVoiceName,
  pace: TtsPace,
  language: TtsLanguage
): string {
  return createHash('sha256')
    .update(`v2|${language}|${voiceName}|${pace}|${text.trim()}`)
    .digest('hex')
    .slice(0, 24);
}

/**
 * Splits story text (FR / EN / ZH) into paragraph-aware, sentence-bounded segments.
 */
export function chunkStoryText(text: string): Array<{ text: string; pauseAfterMs: number }> {
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: Array<{ text: string; pauseAfterMs: number }> = [];

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const paragraph = paragraphs[pIdx].replace(/\n+/g, ' ');
    const sentences = paragraph
      .split(/(?<=[.!?…。！？])\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    let current = '';
    for (const sentence of sentences) {
      if (sentence.length > MAX_CHUNK_CHARS) {
        if (current) {
          chunks.push({ text: current, pauseAfterMs: 140 });
          current = '';
        }
        const clauses = sentence.split(/(?<=[,;:])\s*/);
        let clauseBuf = '';
        for (const clause of clauses) {
          if ((clauseBuf + ' ' + clause).trim().length <= MAX_CHUNK_CHARS) {
            clauseBuf = (clauseBuf + ' ' + clause).trim();
          } else {
            if (clauseBuf) chunks.push({ text: clauseBuf, pauseAfterMs: 120 });
            clauseBuf = clause.slice(0, MAX_CHUNK_CHARS);
          }
        }
        if (clauseBuf) {
          chunks.push({ text: clauseBuf, pauseAfterMs: 180 });
        }
        continue;
      }

      const candidate = current ? `${current} ${sentence}` : sentence;
      if (candidate.length <= MAX_CHUNK_CHARS) {
        current = candidate;
      } else {
        chunks.push({ text: current, pauseAfterMs: 160 });
        current = sentence;
      }
    }

    if (current) {
      const isLastParagraph = pIdx === paragraphs.length - 1;
      chunks.push({
        text: current,
        pauseAfterMs: isLastParagraph ? 0 : 420,
      });
    }
  }

  return chunks;
}

function extractPcmFromWav(wavBuffer: Buffer): Int16Array {
  let dataOffset = 44;
  let dataLength = wavBuffer.length - 44;

  if (wavBuffer.length >= 12 && wavBuffer.subarray(0, 4).toString('ascii') === 'RIFF') {
    let offset = 12;
    while (offset + 8 <= wavBuffer.length) {
      const chunkId = wavBuffer.subarray(offset, offset + 4).toString('ascii');
      const chunkSize = wavBuffer.readUInt32LE(offset + 4);
      if (chunkId === 'data') {
        dataOffset = offset + 8;
        dataLength = Math.min(chunkSize, wavBuffer.length - dataOffset);
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
  } else {
    dataOffset = 0;
    dataLength = wavBuffer.length;
  }

  const usableBytes = dataLength - (dataLength % 2);
  const sampleCount = usableBytes / 2;
  const pcm = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    pcm[i] = wavBuffer.readInt16LE(dataOffset + i * 2);
  }
  return pcm;
}

export function encodePcmToMp3(pcm: Int16Array): Buffer {
  const encoder = new Mp3Encoder(1, SAMPLE_RATE, MP3_KBPS);
  const blockSize = 1152;
  const mp3Parts: Uint8Array[] = [];

  for (let i = 0; i < pcm.length; i += blockSize) {
    const slice = pcm.subarray(i, Math.min(i + blockSize, pcm.length));
    const encoded = encoder.encodeBuffer(slice);
    if (encoded.length > 0) {
      mp3Parts.push(encoded);
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Parts.push(flushed);
  }

  return Buffer.concat(mp3Parts.map((part) => Buffer.from(part)));
}

function concatPcmSegments(segments: Array<{ pcm: Int16Array; pauseAfterMs: number }>): Int16Array {
  let totalSamples = 0;
  for (const seg of segments) {
    totalSamples += seg.pcm.length + Math.round((seg.pauseAfterMs / 1000) * SAMPLE_RATE);
  }

  const merged = new Int16Array(totalSamples);
  let cursor = 0;
  for (const seg of segments) {
    merged.set(seg.pcm, cursor);
    cursor += seg.pcm.length + Math.round((seg.pauseAfterMs / 1000) * SAMPLE_RATE);
  }
  return merged;
}

function buildVoiceStyle(pace: TtsPace, language: TtsLanguage): string {
  const langLabel =
    language === 'en' ? 'English' : language === 'zh' ? 'Mandarin Chinese' : 'French';
  if (pace === 'gentle') {
    return `Warm, soothing, tender ${langLabel} children storyteller speaking slowly and clearly for a 2 to 4 year old toddler at bedtime, natural native pronunciation`;
  }
  if (pace === 'lively') {
    return `Warm, playful, smiling ${langLabel} children storyteller speaking clearly and expressively for a 2 to 4 year old toddler, natural native pronunciation`;
  }
  return `Warm, gentle, clear ${langLabel} children storyteller speaking naturally for a 2 to 4 year old toddler, natural native pronunciation`;
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts) break;
      const delayMs = 350 * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function synthesizeSegmentPcm(
  ttsAi: GoogleGenAI,
  text: string,
  voiceName: TtsVoiceName,
  pace: TtsPace,
  language: TtsLanguage
): Promise<Int16Array> {
  return withRetry(async () => {
    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style: buildVoiceStyle(pace, language),
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error('TTS model returned an empty audio payload.');
    }
    const wavBuffer = Buffer.from(base64Audio, 'base64');
    return extractPcmFromWav(wavBuffer);
  });
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

export async function synthesizeStoryMp3(
  ttsAi: GoogleGenAI,
  text: string,
  voiceName: TtsVoiceName,
  pace: TtsPace,
  language: TtsLanguage = 'fr'
): Promise<{ entry: CachedAudioEntry; cached: boolean }> {
  const cleanText = text.trim();
  const cacheKey = buildAudioCacheKey(cleanText, voiceName, pace, language);
  const existing = getCachedAudio(cacheKey);
  if (existing) {
    return { entry: existing, cached: true };
  }

  const chunks = chunkStoryText(cleanText);
  const synthesized = await mapWithConcurrency(chunks, MAX_CONCURRENCY, async (chunk) => {
    const pcm = await synthesizeSegmentPcm(ttsAi, chunk.text, voiceName, pace, language);
    return { pcm, pauseAfterMs: chunk.pauseAfterMs };
  });

  const mergedPcm = concatPcmSegments(synthesized);
  const mp3 = encodePcmToMp3(mergedPcm);
  const durationSeconds = Math.max(1, Math.round(mergedPcm.length / SAMPLE_RATE));

  const entry: CachedAudioEntry = {
    cacheKey,
    mp3,
    pcm: mergedPcm,
    durationSeconds,
    createdAt: Date.now(),
  };
  setCacheEntry(cacheKey, entry);
  return { entry, cached: false };
}

export async function synthesizePlaylistMp3(
  ttsAi: GoogleGenAI,
  tracks: Array<{ text: string; voiceName: TtsVoiceName; pace: TtsPace; language?: TtsLanguage }>
): Promise<{ entry: CachedAudioEntry; cached: boolean }> {
  const compositeHash = createHash('sha256')
    .update(
      tracks
        .map((t) => `${t.language || 'fr'}|${t.voiceName}|${t.pace}|${t.text.trim()}`)
        .join('\n---TRACK---\n')
    )
    .digest('hex')
    .slice(0, 24);
  const playlistCacheKey = `pl_${compositeHash}`;

  const existing = getCachedAudio(playlistCacheKey);
  if (existing) {
    return { entry: existing, cached: true };
  }

  const trackEntries = await mapWithConcurrency(tracks, 2, async (track) => {
    const { entry } = await synthesizeStoryMp3(
      ttsAi,
      track.text,
      track.voiceName,
      track.pace,
      track.language || 'fr'
    );
    return entry;
  });

  const segments = trackEntries.map((entry, idx) => ({
    pcm: entry.pcm,
    pauseAfterMs: idx === trackEntries.length - 1 ? 0 : 1200,
  }));

  const mergedPcm = concatPcmSegments(segments);
  const mp3 = encodePcmToMp3(mergedPcm);
  const durationSeconds = Math.max(1, Math.round(mergedPcm.length / SAMPLE_RATE));

  const entry: CachedAudioEntry = {
    cacheKey: playlistCacheKey,
    mp3,
    pcm: mergedPcm,
    durationSeconds,
    createdAt: Date.now(),
  };
  setCacheEntry(playlistCacheKey, entry);
  return { entry, cached: false };
}

export interface TrackBundleItem {
  index: number;
  title: string;
  description: string;
  filename: string;
  cacheKey: string;
  durationSeconds: number;
  byteLength: number;
  pubDate: Date;
}

export interface CachedTrackBundle {
  bundleId: string;
  childName: string;
  language: TtsLanguage;
  zipFilename: string;
  zipBuffer: Buffer;
  totalDurationSeconds: number;
  tracks: TrackBundleItem[];
  createdAt: number;
}

const bundleCache = new Map<string, CachedTrackBundle>();

function setBundleEntry(bundleId: string, bundle: CachedTrackBundle): void {
  if (bundleCache.has(bundleId)) {
    bundleCache.delete(bundleId);
  }
  bundleCache.set(bundleId, bundle);
  while (bundleCache.size > MAX_BUNDLE_ENTRIES) {
    const oldestKey = bundleCache.keys().next().value;
    if (!oldestKey) break;
    bundleCache.delete(oldestKey);
  }
}

export function getCachedTrackBundle(bundleId: string): CachedTrackBundle | undefined {
  const found = bundleCache.get(bundleId);
  if (!found) return undefined;
  bundleCache.delete(bundleId);
  bundleCache.set(bundleId, found);
  return found;
}

export async function preparePlaylistTrackBundle(
  ttsAi: GoogleGenAI,
  childName: string,
  language: TtsLanguage,
  tracks: Array<{
    title: string;
    description?: string;
    text: string;
    voiceName: TtsVoiceName;
    pace: TtsPace;
    language?: TtsLanguage;
  }>
): Promise<{ bundle: CachedTrackBundle; cached: boolean }> {
  const cleanChild = childName.trim().slice(0, 40) || 'TinyPod';
  const hash = createHash('sha256')
    .update(
      `bundle_v1|${cleanChild}|${language}|` +
        tracks
          .map(
            (t, idx) =>
              `${idx}|${t.title}|${t.language || 'fr'}|${t.voiceName}|${t.pace}|${t.text.trim()}`
          )
          .join('\n---ITEM---\n')
    )
    .digest('hex')
    .slice(0, 24);
  const bundleId = `pod_${hash}`;

  const existing = getCachedTrackBundle(bundleId);
  if (existing && existing.tracks.every((t) => Boolean(getCachedAudio(t.cacheKey)))) {
    return { bundle: existing, cached: true };
  }

  const albumTitle = `TinyPod Tales — ${cleanChild}`;
  const baseTimeMs = Date.now();
  const totalTracks = tracks.length;

  const synthesized = await mapWithConcurrency(tracks, 2, async (track, idx) => {
    const { entry } = await synthesizeStoryMp3(
      ttsAi,
      track.text,
      track.voiceName,
      track.pace,
      track.language || 'fr'
    );

    const trackNum = idx + 1;
    const taggedMp3 = prependId3v2Tags(entry.mp3, {
      title: track.title,
      artist: 'TinyPod Tales',
      album: albumTitle,
      trackNumber: trackNum,
      totalTracks,
    });

    const taggedKey = `tr_${createHash('sha256')
      .update(`${entry.cacheKey}|${trackNum}/${totalTracks}|${track.title}|${albumTitle}`)
      .digest('hex')
      .slice(0, 22)}`;

    setCacheEntry(taggedKey, {
      cacheKey: taggedKey,
      mp3: taggedMp3,
      pcm: entry.pcm,
      durationSeconds: entry.durationSeconds,
      createdAt: Date.now(),
    });

    const prefix = String(trackNum).padStart(2, '0');
    const filename = `${prefix}-${slugifyAscii(track.title)}.mp3`;

    return {
      item: {
        index: trackNum,
        title: track.title,
        description:
          (track.description || '').trim() ||
          `Personalized TinyPod Tales audio story for ${cleanChild}.`,
        filename,
        cacheKey: taggedKey,
        durationSeconds: entry.durationSeconds,
        byteLength: taggedMp3.length,
        // Space episode timestamps by 1 minute so podcast apps preserve playlist order
        pubDate: new Date(baseTimeMs - (totalTracks - trackNum) * 60_000),
      } satisfies TrackBundleItem,
      mp3: taggedMp3,
    };
  });

  const zipBuffer = buildStoreZip(
    synthesized.map((s) => ({
      filename: s.item.filename,
      data: s.mp3,
    }))
  );

  const bundle: CachedTrackBundle = {
    bundleId,
    childName: cleanChild,
    language,
    zipFilename: `tinypod-tales-${slugifyAscii(cleanChild)}-tracks.zip`,
    zipBuffer,
    totalDurationSeconds: synthesized.reduce((sum, s) => sum + s.item.durationSeconds, 0),
    tracks: synthesized.map((s) => s.item),
    createdAt: Date.now(),
  };

  setBundleEntry(bundleId, bundle);
  return { bundle, cached: false };
}

