import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildHighlightSegments, extractFirstSentence, resolveHighlightOffsets } from './highlightSegments.ts';
import { formatLocalDateIso } from './dateFormat.ts';
import { resolveProjectLoadTarget } from './deepLink.ts';
import { parseSafeMarkdownBlocks } from './markdownPreview.ts';
import { loadMigratedPreferences, PREFS_STORAGE_KEY_V2, PREFS_STORAGE_KEY_V3 } from './profileMigration.ts';

describe('buildHighlightSegments (Review Focus #1)', () => {
  it('falls back to quote matching when stale offsets have same length as quote (Finding #3)', () => {
    const text = 'Elasticity lets cloud systems scale up and scale down automatically.';
    const quote = 'Elasticity lets cloud';
    // Stale shifted offsets: same length as quote, but pointing to wrong substring
    const segments = buildHighlightSegments(text, [
      { id: 'shifted', color: 'spark', start: 22, end: 22 + quote.length, quote },
    ]);

    assert.equal(segments.map((s) => s.text).join(''), text);
    const hit = segments.find((s) => s.highlightId === 'shifted');
    assert.ok(hit);
    assert.equal(hit.text, quote);
  });

  it('resolveHighlightOffsets returns null offsets when quote is missing instead of [0, len] (Finding #3)', () => {
    const missing = resolveHighlightOffsets('Some paragraph text.', 'absent quote');
    assert.equal(missing.start, null);
    assert.equal(missing.end, null);

    const found = resolveHighlightOffsets('Some paragraph text.', 'paragraph');
    assert.equal(found.start, 5);
    assert.equal(found.end, 14);
  });

  it('preserves full text and resolves overlapping + out-of-bounds offsets without duplicating text', () => {
    const text = 'Elasticity lets cloud systems scale up and scale down automatically.';
    const segments = buildHighlightSegments(text, [
      { id: 'h1', color: 'iris', start: 0, end: 25, quote: 'Elasticity lets cloud' },
      { id: 'h2', color: 'spark', start: 16, end: 40, quote: 'cloud systems scale up' },
      { id: 'h3', color: 'rose', start: 55, end: 999, quote: 'automatically.' },
    ]);

    assert.equal(segments.map((s) => s.text).join(''), text);
    assert.ok(segments.some((s) => s.highlightId === 'h1' && s.color === 'iris'));
    assert.ok(segments.some((s) => s.highlightId === 'h3' && s.color === 'rose'));
  });

  it('falls back to substring quote matching when offsets are missing and preserves Arabic RTL text', () => {
    const text = 'تتيح المرونة (Elasticity) للنظام التوسع تلقائياً عند زيادة الحمل.';
    const segments = buildHighlightSegments(text, [
      { id: 'ar1', color: 'verdant', quote: 'المرونة (Elasticity)' },
    ]);

    assert.equal(segments.map((s) => s.text).join(''), text);
    const hit = segments.find((s) => s.highlightId === 'ar1');
    assert.ok(hit);
    assert.equal(hit.text, 'المرونة (Elasticity)');
    assert.equal(hit.color, 'verdant');
  });

  it('returns original text untouched when highlight quote is not found', () => {
    const text = 'Plain lecture paragraph.';
    const segments = buildHighlightSegments(text, [
      { id: 'missing', color: 'iris', quote: 'not in text' },
    ]);

    assert.equal(segments.length, 1);
    assert.equal(segments[0].text, text);
    assert.equal(segments[0].highlightId, undefined);
  });
});

describe('loadMigratedPreferences (Review Focus #2)', () => {
  it('migrates v2 full profile to guidedSessions=true and preserves balanced/pure as guidedSessions=false', () => {
    const fullStore = new Map<string, string>([
      [
        PREFS_STORAGE_KEY_V2,
        JSON.stringify({
          profileId: 'full',
          customProfileName: 'My Custom Mode',
          explanations: true,
          quizDrafts: true,
          recallHints: true,
        }),
      ],
    ]);
    const migratedFull = loadMigratedPreferences((k) => fullStore.get(k) ?? null);
    assert.equal(migratedFull.profileId, 'full');
    assert.equal(migratedFull.guidedSessions, true);

    const balancedStore = new Map<string, string>([
      [
        PREFS_STORAGE_KEY_V2,
        JSON.stringify({
          profileId: 'balanced',
          explanations: true,
          quizDrafts: false,
          recallHints: true,
        }),
      ],
    ]);
    const migratedBalanced = loadMigratedPreferences((k) => balancedStore.get(k) ?? null);
    assert.equal(migratedBalanced.profileId, 'balanced');
    assert.equal(migratedBalanced.guidedSessions, false);
  });

  it('prefers v3 storage over v2 and falls back safely to Pure Study on corrupt JSON', () => {
    const v3Store = new Map<string, string>([
      [PREFS_STORAGE_KEY_V2, JSON.stringify({ profileId: 'full' })],
      [
        PREFS_STORAGE_KEY_V3,
        JSON.stringify({
          profileId: 'custom',
          customProfileName: 'Manual Guided',
          explanations: false,
          quizDrafts: false,
          recallHints: false,
          guidedSessions: true,
        }),
      ],
    ]);
    const loaded = loadMigratedPreferences((k) => v3Store.get(k) ?? null);
    assert.equal(loaded.profileId, 'custom');
    assert.equal(loaded.customProfileName, 'Manual Guided');
    assert.equal(loaded.guidedSessions, true);
    assert.equal(loaded.explanations, false);

    const broken = loadMigratedPreferences(() => '{not valid json');
    assert.equal(broken.profileId, 'pure');
    assert.equal(broken.explanations, false);
    assert.equal(broken.guidedSessions, false);
  });
});

describe('parseSafeMarkdownBlocks (Review Focus #3)', () => {
  it('parses headings, lists, blockquotes, and inline emphasis while keeping raw HTML literal', () => {
    const md = [
      '## Key Idea',
      'Regular text with **bold**, *italic*, and `code`.',
      '- Bullet one',
      '- Bullet two',
      '> Quoted line',
      '<script>alert("xss")</script> <img src=x onerror=alert(1)>',
    ].join('\n');

    const blocks = parseSafeMarkdownBlocks(md);
    assert.equal(blocks[0].kind, 'heading');
    assert.equal(blocks[1].kind, 'paragraph');
    assert.ok(blocks[1].spans.some((s) => s.kind === 'bold' && s.text === 'bold'));
    assert.ok(blocks[1].spans.some((s) => s.kind === 'code' && s.text === 'code'));
    assert.equal(blocks[2].kind, 'list');
    assert.equal(blocks[2].items.length, 2);
    assert.equal(blocks[3].kind, 'blockquote');
    assert.equal(blocks[4].kind, 'paragraph');
    const rawHtmlLine = blocks[4].spans.map((s) => s.text).join('');
    assert.ok(rawHtmlLine.includes('<script>alert("xss")</script>'));
  });
});

describe('resolveProjectLoadTarget (Finding #1 — Cross-course deep-link preservation)', () => {
  it('honors pending cross-course deep-link target instead of resetting to docs[0] page 1', () => {
    const target = resolveProjectLoadTarget(
      'proj-b',
      [{ id: 'doc-1' }, { id: 'doc-2' }],
      { projectId: 'proj-b', documentId: 'doc-2', chunkId: 'chunk-9', pageNumber: 4 }
    );

    assert.equal(target.documentId, 'doc-2');
    assert.equal(target.chunkId, 'chunk-9');
    assert.equal(target.pageNumber, 4);
    assert.equal(target.consumedPending, true);
  });

  it('ignores pending target for a different project and defaults to docs[0] page 1', () => {
    const target = resolveProjectLoadTarget(
      'proj-b',
      [{ id: 'doc-1' }, { id: 'doc-2' }],
      { projectId: 'proj-a', documentId: 'doc-99', chunkId: 'chunk-1', pageNumber: 7 }
    );

    assert.equal(target.documentId, 'doc-1');
    assert.equal(target.chunkId, null);
    assert.equal(target.pageNumber, 1);
    assert.equal(target.consumedPending, false);
  });
});

describe('extractFirstSentence & formatLocalDateIso (QA Polish)', () => {
  it('extractFirstSentence stops at sentence boundary without cutting mid-word', () => {
    const paragraph =
      'Elasticity is the degree to which a cloud system adapts to workload changes by provisioning and de-provisioning compute resources automatically, such that at each point in time the available resources match the current demand as closely as possible. Unlike static provisioning, it shrinks capacity when traffic drops.';
    assert.equal(
      extractFirstSentence(paragraph),
      'Elasticity is the degree to which a cloud system adapts to workload changes by provisioning and de-provisioning compute resources automatically, such that at each point in time the available resources match the current demand as closely as possible.'
    );

    const longNoPunct = 'word '.repeat(60).trim();
    const cut = extractFirstSentence(longNoPunct, 50);
    assert.ok(cut.length <= 50);
    assert.ok(!cut.endsWith(' '));
    assert.ok(longNoPunct.startsWith(cut));
    assert.equal(longNoPunct[cut.length], ' ');
  });

  it('formatLocalDateIso uses local calendar date instead of UTC shift', () => {
    const localLate = new Date(2026, 11, 26, 23, 30, 0);
    assert.equal(formatLocalDateIso(0, localLate), '2026-12-26');
    assert.equal(formatLocalDateIso(2, localLate), '2026-12-28');
  });
});
