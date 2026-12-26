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

    // If explicit offsets are absent, empty, or disagree with quote text, fall back to quote search
    const quote = (h.quote ?? '').trim();
    if (quote && (start < 0 || end <= start || (end - start < quote.length && !content.slice(start, end).includes(quote)))) {
      const idx = content.indexOf(quote);
      if (idx >= 0) {
        start = idx;
        end = Math.min(content.length, idx + quote.length);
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
