export type HighlightColorKey = 'iris' | 'spark' | 'verdant' | 'rose';

export interface InlineHighlightInput {
  id: string;
  color?: string | null;
  quote?: string | null;
  start?: number | null;
  end?: number | null;
}

export interface TextSegment {
  text: string;
  highlightId?: string;
  color?: HighlightColorKey;
}

function normalizeColor(color?: string | null): HighlightColorKey {
  switch ((color ?? '').trim().toLowerCase()) {
    case 'spark':
      return 'spark';
    case 'verdant':
      return 'verdant';
    case 'rose':
      return 'rose';
    default:
      return 'iris';
  }
}

export function extractFirstSentence(content: string, maxLength = 220): string {
  const trimmed = content.trim();
  if (!trimmed) return '';

  const limit = Math.min(trimmed.length, maxLength);
  for (let i = 15; i < limit; i++) {
    const ch = trimmed[i];
    if (ch === '.' || ch === '!' || ch === '?' || ch === '؟' || ch === '\n') {
      return trimmed.slice(0, i + 1).trim();
    }
  }

  if (trimmed.length <= maxLength) {
    return trimmed;
  }

  const lastSpace = trimmed.lastIndexOf(' ', maxLength);
  const cut = lastSpace > 20 ? lastSpace : maxLength;
  return trimmed.slice(0, cut).trim();
}

export function resolveHighlightOffsets(
  content: string,
  quote: string,
  explicitStart?: number,
  explicitEnd?: number
): { start: number | null; end: number | null } {
  const cleanQuote = quote.trim();
  if (
    typeof explicitStart === 'number' &&
    typeof explicitEnd === 'number' &&
    explicitStart >= 0 &&
    explicitEnd > explicitStart &&
    explicitEnd <= content.length &&
    (!cleanQuote || content.slice(explicitStart, explicitEnd).includes(cleanQuote))
  ) {
    return { start: explicitStart, end: explicitEnd };
  }

  if (!cleanQuote) {
    return { start: null, end: null };
  }

  const idx = content.indexOf(cleanQuote);
  if (idx < 0) {
    return { start: null, end: null };
  }

  return { start: idx, end: Math.min(content.length, idx + cleanQuote.length) };
}

export function buildHighlightSegments(
  content: string,
  highlights: InlineHighlightInput[]
): TextSegment[] {
  if (!content || highlights.length === 0) {
    return content ? [{ text: content }] : [];
  }

  const resolved: { start: number; end: number; id: string; color: HighlightColorKey }[] = [];

  for (const h of highlights) {
    let start = typeof h.start === 'number' && Number.isFinite(h.start) ? Math.floor(h.start) : -1;
    let end = typeof h.end === 'number' && Number.isFinite(h.end) ? Math.floor(h.end) : -1;

    if (start >= 0 && end > start) {
      start = Math.max(0, Math.min(content.length, start));
      end = Math.max(0, Math.min(content.length, end));
    } else {
      start = -1;
      end = -1;
    }

    // Fall back to exact quote search whenever offsets are missing, empty, or do not contain the quote (handles shifted/stale offsets of any length)
    const quote = (h.quote ?? '').trim();
    if (quote && (start < 0 || end <= start || !content.slice(start, end).includes(quote))) {
      const idx = content.indexOf(quote);
      if (idx >= 0) {
        start = idx;
        end = Math.min(content.length, idx + quote.length);
      } else if (start < 0 || end <= start) {
        start = -1;
        end = -1;
      }
    }

    if (start >= 0 && end > start) {
      resolved.push({ start, end, id: h.id, color: normalizeColor(h.color) });
    }
  }

  if (resolved.length === 0) {
    return [{ text: content }];
  }

  resolved.sort((a, b) => a.start - b.start || b.end - a.end);

  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const r of resolved) {
    const segStart = Math.max(cursor, r.start);
    if (segStart >= r.end) {
      continue;
    }
    if (segStart > cursor) {
      segments.push({ text: content.slice(cursor, segStart) });
    }
    segments.push({
      text: content.slice(segStart, r.end),
      highlightId: r.id,
      color: r.color,
    });
    cursor = r.end;
  }

  if (cursor < content.length) {
    segments.push({ text: content.slice(cursor) });
  }

  return segments;
}
