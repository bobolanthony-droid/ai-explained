import { describe, expect, it } from 'vitest';
import { loadLocale, loadShared } from '../../scripts/content-lib';
import { frenchTypography } from '../../src/content/typography';
import { parseRichText, plainText } from '../../src/content/richtext';
import { LocaleContentSchema, SharedSchema } from '../../src/content/schema';
import { crossCheck } from '../../src/content/validate';
import {
  EMPTY_PROGRESS,
  POINTS,
  RANKS,
  answerResult,
  lessonPoints,
  openLevelCount,
  quizKey,
  rankFor,
  spotKey,
  stepAfter,
  totalPoints,
} from '../../src/store/progressLogic';

const levels = [
  { id: 'one', lessons: ['a', 'b'] },
  { id: 'two', lessons: ['c', 'd'] },
  { id: 'three', lessons: ['e'] },
];
const start = EMPTY_PROGRESS;

describe('levels', () => {
  it('opens only the first level at the start', () => {
    expect(openLevelCount(levels, start)).toBe(1);
    expect(openLevelCount(levels, { ...start, completed: { a: 'x' } })).toBe(1);
  });
  it('opens the next level when every lesson of one is done', () => {
    expect(openLevelCount(levels, { ...start, completed: { a: 'x', b: 'x' } })).toBe(2);
    expect(openLevelCount(levels, { ...start, completed: { a: 'x', b: 'x', c: 'x', d: 'x', e: 'x' } })).toBe(3);
  });
  it('can be opened early, along with everything before', () => {
    expect(openLevelCount(levels, { ...start, unlocked: ['three'] })).toBe(3);
  });
  it('keeps levels open for people who used the app before levels existed', () => {
    expect(openLevelCount(levels, { ...start, completed: { c: 'x' } })).toBe(2);
    expect(openLevelCount(levels, { ...start, lastLesson: 'e' })).toBe(3);
  });
  it('never suggests a locked or finished lesson as the next step', () => {
    expect(stepAfter(levels, 'a', { ...start, completed: { a: 'x' } })).toBe('b');
    expect(stepAfter(levels, 'b', { ...start, completed: { b: 'x' } })).toBe('a'); // level two still locked
    expect(stepAfter(levels, 'b', { ...start, completed: { a: 'x', b: 'x' } })).toBe('c');
    expect(stepAfter(levels, 'e', { ...start, completed: { a: 'x', b: 'x', c: 'x', d: 'x', e: 'x' } })).toBeNull();
  });
});

describe('points', () => {
  it('gives more for a right first answer, and never takes points back', () => {
    expect(answerResult(undefined, true)).toBe('first');
    expect(answerResult(undefined, false)).toBe('missed');
    expect(answerResult('missed', true)).toBe('retry');
    expect(answerResult('first', false)).toBe('first');
    expect(answerResult('retry', false)).toBe('retry');
  });
  it('adds up lessons, exercises and answers', () => {
    const p = {
      ...start,
      completed: { a: 'x' },
      exercises: { ex: 'x' },
      answers: { [quizKey('a', 0)]: 'first', [quizKey('b', 0)]: 'retry', [spotKey('ex', 'p')]: 'missed' } as const,
    };
    expect(totalPoints(p)).toBe(20 + 20 + 10 + 5);
    expect(lessonPoints(p, 'a')).toBe(30);
  });
  it('moves through the ranks', () => {
    expect(rankFor(0)).toMatchObject({ rank: { id: 'curious' }, toNext: 80, fraction: 0 });
    expect(rankFor(80).rank.id).toBe('exploring');
    expect(rankFor(9999)).toMatchObject({ rank: { id: 'guide' }, next: null, toNext: 0, fraction: 1 });
  });
  it('the top rank can be reached even with a wrong try on every question', () => {
    const en = LocaleContentSchema.parse(loadLocale('en'));
    const questions = en.lessons.reduce((n, l) => n + l.quickCheck!.length, 0);
    const mistakes = en.exercises.reduce((n, e) => n + e.spot.parts.filter((p) => p.mistake).length, 0);
    const worst =
      en.lessons.length * POINTS.lesson + en.exercises.length * POINTS.exercise + (questions + mistakes) * POINTS.retry;
    expect(worst).toBeGreaterThanOrEqual(RANKS[RANKS.length - 1].from);
  });
});

describe('bold key words', () => {
  it('are parsed, and removed from plain text', () => {
    expect(parseRichText('Start with **the task**, then [[prompt]].')).toEqual([
      { text: 'Start with ' },
      { bold: 'the task' },
      { text: ', then ' },
      { termId: 'prompt', label: undefined },
      { text: '.' },
    ]);
    expect(plainText('**Role.** Who')).toBe('Role. Who');
  });
  it('get a curly apostrophe before them in French', () => {
    expect(frenchTypography("d'**indiquer**")).toBe('d’**indiquer**');
  });
  it('must be closed, and only used where the app shows them', () => {
    const shared = SharedSchema.parse(loadShared());
    const en = LocaleContentSchema.parse(loadLocale('en'));
    const withFirst = (patch: object) => crossCheck(shared, { ...en, lessons: en.lessons.map((l, i) => (i ? l : { ...l, ...patch })) }, 'en').join('\n');
    expect(withFirst({ opener: 'An **open bold' })).toContain('is not closed');
    expect(withFirst({ title: 'A **title**' })).toContain('is not supported here');
  });
});

describe('spot the mistakes', () => {
  it('has the same mistakes in both languages', () => {
    const wrong = (code: string) =>
      LocaleContentSchema.parse(loadLocale(code)).exercises.map((e) => [e.id, e.spot.parts.map((p) => [p.id, !!p.mistake])]);
    expect(wrong('fr')).toEqual(wrong('en'));
  });
});
