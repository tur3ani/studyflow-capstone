export type InlineSpan =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; text: string }
  | { kind: 'italic'; text: string }
  | { kind: 'code'; text: string };

export type MarkdownBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; spans: InlineSpan[] }
  | { kind: 'paragraph'; spans: InlineSpan[] }
  | { kind: 'list'; items: InlineSpan[][] }
  | { kind: 'blockquote'; spans: InlineSpan[] };

const INLINE_PATTERN = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*)/g;

export function parseInlineSpans(line: string): InlineSpan[] {
  const spans: InlineSpan[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(INLINE_PATTERN)) {
    const idx = match.index ?? 0;
    const token = match[0];

    if (idx > lastIndex) {
      spans.push({ kind: 'text', text: line.slice(lastIndex, idx) });
    }

    if (token.startsWith('**') && token.endsWith('**')) {
      spans.push({ kind: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('`') && token.endsWith('`')) {
      spans.push({ kind: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      spans.push({ kind: 'italic', text: token.slice(1, -1) });
    } else {
      spans.push({ kind: 'text', text: token });
    }

    lastIndex = idx + token.length;
  }

  if (lastIndex < line.length) {
    spans.push({ kind: 'text', text: line.slice(lastIndex) });
  }

  return spans.length > 0 ? spans : [{ kind: 'text', text: line }];
}

export function parseSafeMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = (markdown ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
      blocks.push({ kind: 'heading', level, spans: parseInlineSpans(headingMatch[2]) });
      i += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: InlineSpan[][] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(parseInlineSpans(lines[i].trim().replace(/^[-*•]\s+/, '')));
        i += 1;
      }
      blocks.push({ kind: 'list', items });
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ kind: 'blockquote', spans: parseInlineSpans(quoteLines.join(' ')) });
      continue;
    }

    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const nxt = lines[i].trim();
      if (!nxt || /^(#{1,3})\s+/.test(nxt) || /^[-*•]\s+/.test(nxt) || nxt.startsWith('>')) {
        break;
      }
      paraLines.push(nxt);
      i += 1;
    }
    blocks.push({ kind: 'paragraph', spans: parseInlineSpans(paraLines.join(' ')) });
  }

  return blocks;
}
