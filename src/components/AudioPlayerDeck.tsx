import { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { formatDuration, slugifyFilename } from '../lib/frenchTemplate';

interface AudioPlayerDeckProps {
  title: string;
  subtitle: string;
  audioUrl: string | null;
  durationSeconds: number | null;
  isGenerating: boolean;
  cachedHit: boolean | null;
  error: string | null;
  onGenerate: () => void;
  canGenerate: boolean;
  generateLabel: string;
  generatingLabel?: string;
  downloadLabel?: string;
  readyHint?: string;
  disabledHint?: string;
  childName: string;
  onRequestDownload?: () => void;
  onTrackEnded?: () => void;
}

export function AudioPlayerDeck({
  title,
  subtitle,
  audioUrl,
  durationSeconds,
  isGenerating,
  cachedHit,
  error,
  onGenerate,
  canGenerate,
  generateLabel,
  generatingLabel = 'Préparation MP3…',
  downloadLabel = 'Télécharger MP3',
  readyHint,
  disabledHint,
  childName,
  onRequestDownload,
  onTrackEnded,
}: AudioPlayerDeckProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalTime, setTotalTime] = useState(durationSeconds || 0);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setTotalTime(durationSeconds || 0);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.load();
    }
  }, [audioUrl, durationSeconds]);

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (value: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = value;
    setCurrentTime(value);
  };

  const downloadHref = audioUrl
    ? `${audioUrl}?download=1&filename=${encodeURIComponent(
        `${slugifyFilename(title)}-${slugifyFilename(childName)}`
      )}`
    : null;

  return (
    <div className="bg-parchment/70 border border-stone rounded-xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-medium text-taupe">
            {subtitle}
            {cachedHit !== null && audioUrl ? (
              <span> · {cachedHit ? 'Cache instantané' : 'MP3 prêt'}</span>
            ) : null}
          </div>
          <h3 className="text-base font-semibold text-ink truncate mt-0.5">{title}</h3>
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={!canGenerate || isGenerating}
          className="px-4 py-2 bg-terracotta text-white text-xs font-semibold rounded-lg hover:bg-terracotta-dark disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{generatingLabel}</span>
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5" />
              <span>{generateLabel}</span>
            </>
          )}
        </button>
      </div>

      {error ? (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </div>
      ) : null}

      {audioUrl ? (
        <div className="space-y-3 pt-1">
          <audio
            ref={audioRef}
            src={audioUrl}
            preload="metadata"
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                setTotalTime(e.currentTarget.duration);
              }
            }}
            onEnded={() => {
              setIsPlaying(false);
              onTrackEnded?.();
            }}
          />

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlayback}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-lg bg-ink text-cream flex items-center justify-center hover:bg-ink/90 transition-colors shrink-0"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <div className="flex-1 min-w-0 space-y-1">
              <input
                type="range"
                min={0}
                max={Math.max(1, totalTime || 1)}
                step={0.25}
                value={Math.min(currentTime, Math.max(1, totalTime || 1))}
                onChange={(e) => handleSeek(Number(e.target.value))}
                aria-label="Position de lecture"
                className="w-full accent-terracotta cursor-pointer h-1.5"
              />
              <div className="flex items-center justify-between text-xs font-mono tabular-nums text-taupe">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(totalTime)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleSeek(0)}
              aria-label="Recommencer"
              className="w-9 h-9 rounded-lg border border-stone bg-alabaster text-ink flex items-center justify-center hover:bg-parchment transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            {onRequestDownload ? (
              <button
                type="button"
                onClick={onRequestDownload}
                className="px-3.5 py-2 rounded-lg border border-stone bg-alabaster text-ink text-xs font-medium hover:bg-parchment transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadLabel}</span>
              </button>
            ) : downloadHref ? (
              <a
                href={downloadHref}
                download
                className="px-3.5 py-2 rounded-lg border border-stone bg-alabaster text-ink text-xs font-medium hover:bg-parchment transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloadLabel}</span>
              </a>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="text-xs text-taupe pt-1">
          {canGenerate
            ? readyHint || `Prêt pour la lecture personnalisée pour ${childName}.`
            : disabledHint || 'Vérifiez le texte avant de lancer la synthèse vocale.'}
        </div>
      )}
    </div>
  );
}
