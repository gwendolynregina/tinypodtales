import { Download, Loader2, X } from 'lucide-react';
import { formatDuration, slugifyFilename } from '../lib/frenchTemplate';
import type { ParentDictionary } from '../lib/i18n';

interface BetaUnlockModalProps {
  open: boolean;
  dict: ParentDictionary;
  itemTitle: string;
  childName: string;
  isPlaylist: boolean;
  estimatedSeconds: number;
  audioUrl: string | null;
  isPreparing: boolean;
  error: string | null;
  onConfirmDownload: () => Promise<void>;
  onClose: () => void;
}

export function BetaUnlockModal({
  open,
  dict,
  itemTitle,
  childName,
  isPlaylist,
  estimatedSeconds,
  audioUrl,
  isPreparing,
  error,
  onConfirmDownload,
  onClose,
}: BetaUnlockModalProps) {
  if (!open) return null;

  const futurePrice = isPlaylist ? '6,90 €' : '2,90 €';
  const directHref = audioUrl
    ? `${audioUrl}?download=1&filename=${encodeURIComponent(
        `${slugifyFilename(itemTitle)}-${slugifyFilename(childName)}`
      )}&title=${encodeURIComponent(itemTitle)}&childName=${encodeURIComponent(childName)}`
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="beta-modal-title"
    >
      <div className="max-w-md w-full bg-alabaster border border-stone rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-sage">{dict.modalBetaBadge}</div>
            <h2 id="beta-modal-title" className="text-xl font-semibold text-ink mt-1">
              {dict.modalBetaTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.modalCloseBtn}
            className="p-1.5 rounded-lg border border-stone text-taupe hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-taupe leading-relaxed">{dict.modalBetaSubtitle}</p>

        <div className="bg-parchment/70 border border-stone rounded-lg p-4 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-4">
            <span className="font-semibold text-ink truncate">{itemTitle}</span>
            <span className="font-mono text-xs tabular-nums text-taupe shrink-0">
              {formatDuration(estimatedSeconds)} · MP3 128k
            </span>
          </div>
          <div className="text-xs text-taupe">
            {dict.personalizeLabel} : <span className="font-semibold text-ink">{childName}</span>
          </div>
          <div className="pt-2 border-t border-stone flex items-center justify-between text-xs">
            <span className="text-taupe">{dict.modalBetaPriceLabel}</span>
            <span className="font-mono tabular-nums text-ink">
              <span className="line-through text-taupe mr-2">{futurePrice}</span>
              <span className="font-semibold text-sage">0,00 € (Bêta)</span>
            </span>
          </div>
        </div>

        {error ? (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          {directHref ? (
            <a
              href={directHref}
              download
              onClick={() => {
                setTimeout(onClose, 300);
              }}
              className="w-full py-2.5 px-4 bg-terracotta text-white text-sm font-semibold rounded-lg hover:bg-terracotta-dark transition-colors inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>{dict.modalBetaDownloadBtn}</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onConfirmDownload}
              disabled={isPreparing}
              className="w-full py-2.5 px-4 bg-terracotta text-white text-sm font-semibold rounded-lg hover:bg-terracotta-dark disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
            >
              {isPreparing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{dict.audioPreparing}</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>{dict.modalBetaDownloadBtn}</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 text-xs font-medium text-taupe hover:text-ink"
          >
            {dict.modalCloseBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
