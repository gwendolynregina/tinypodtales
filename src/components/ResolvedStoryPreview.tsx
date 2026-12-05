import { useMemo } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { resolveFrenchStory, type ChildGender } from '../lib/frenchTemplate';

interface ResolvedStoryPreviewProps {
  titleTemplate: string;
  bodyTemplate: string;
  childName: string;
  gender: ChildGender;
  isPolished: boolean;
  isDirtyAfterPolish: boolean;
}

interface TextSegment {
  text: string;
  highlighted: boolean;
}

function tokenizeHighlightedPreview(
  template: string,
  childName: string,
  gender: ChildGender
): TextSegment[] {
  // Replace tokens with sentinel markers first, resolve elisions, then split into highlighted segments
  const TOKEN_RE = /(\{\{\s*child_name\s*\}\}|\{\{[^|{}]+\|[^|{}]+\}\})/gi;
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  for (const match of template.matchAll(TOKEN_RE)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      const plain = resolveFrenchStory(template.slice(lastIndex, idx), childName, gender);
      if (plain) segments.push({ text: plain, highlighted: false });
    }
    const resolvedToken = resolveFrenchStory(match[0], childName, gender);
    if (resolvedToken) {
      segments.push({ text: resolvedToken, highlighted: true });
    }
    lastIndex = idx + match[0].length;
  }

  if (lastIndex < template.length) {
    const tail = resolveFrenchStory(template.slice(lastIndex), childName, gender);
    if (tail) segments.push({ text: tail, highlighted: false });
  }

  // Also apply French elision across adjacent plain-text ending ("de ") + highlighted name ("Éléa")
  const VOWEL_START_RE = /^[aeiouyàâäéèêëîïôöùûüÿœæ]/i;
  for (let i = 0; i < segments.length - 1; i++) {
    const curr = segments[i];
    const next = segments[i + 1];
    if (!curr.highlighted && next.highlighted && VOWEL_START_RE.test(next.text.trim())) {
      curr.text = curr.text.replace(/\b(d|D)e\s+$/, '$1\'').replace(/\b(q|Q)ue\s+$/, '$1u\'');
    }
  }

  return segments;
}

export function ResolvedStoryPreview({
  titleTemplate,
  bodyTemplate,
  childName,
  gender,
  isPolished,
  isDirtyAfterPolish,
}: ResolvedStoryPreviewProps) {
  const resolvedTitle = useMemo(
    () => resolveFrenchStory(titleTemplate || 'Votre histoire', childName, gender),
    [titleTemplate, childName, gender]
  );

  const paragraphs = useMemo(() => {
    const rawParas = bodyTemplate.split(/\n{2,}/).filter((p) => p.trim().length > 0);
    return rawParas.map((para) => tokenizeHighlightedPreview(para, childName, gender));
  }, [bodyTemplate, childName, gender]);

  return (
    <div className="bg-alabaster border border-stone rounded-xl p-6 space-y-5">
      <div className="flex items-center justify-between gap-4 border-b border-stone pb-4">
        <div className="min-w-0">
          <div className="text-xs text-taupe">
            Live preview for <span className="font-semibold text-ink">{childName}</span> ·{' '}
            {gender === 'F' ? 'Accord féminin' : 'Accord masculin'}
          </div>
          <h2 className="text-xl font-semibold text-ink mt-1 truncate">{resolvedTitle}</h2>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-medium shrink-0">
          {isPolished && !isDirtyAfterPolish ? (
            <span className="inline-flex items-center gap-1.5 text-sage">
              <CheckCircle2 className="w-4 h-4" />
              <span>French verified (ages 2–4)</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-terracotta">
              <AlertCircle className="w-4 h-4" />
              <span>{isDirtyAfterPolish ? 'Edited — re-verify French' : 'Draft unpolished'}</span>
            </span>
          )}
        </div>
      </div>

      {paragraphs.length > 0 ? (
        <div className="space-y-4 text-[16px] leading-[1.7] text-ink">
          {paragraphs.map((segs, pIdx) => (
            <p key={pIdx} className="whitespace-pre-line">
              {segs.map((seg, sIdx) =>
                seg.highlighted ? (
                  <span
                    key={sIdx}
                    className="text-sage font-semibold underline decoration-sage/40 underline-offset-4"
                  >
                    {seg.text}
                  </span>
                ) : (
                  <span key={sIdx}>{seg.text}</span>
                )
              )}
            </p>
          ))}
        </div>
      ) : (
        <p className="text-sm text-taupe py-8 text-center">
          Write or paste a French story idea on the left and click Polish French to preview it for{' '}
          {childName}.
        </p>
      )}
    </div>
  );
}
