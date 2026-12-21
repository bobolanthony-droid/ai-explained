import { describe, expect, it } from 'vitest';
import { loadLocale, loadShared } from '../../scripts/content-lib';
import { frenchTypography } from '../../src/content/typography';
import { promptHas } from '../../src/content/promptCheck';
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
  writeKey,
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
      answers: { [quizKey('a', 0)]: 'first', [quizKey('b', 0)]: 'retry', [writeKey('ex', 'p')]: 'missed' } as const,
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
    const checks = en.exercises.reduce((n, e) => n + e.checks.length, 0);
    const worst =
      en.lessons.length * POINTS.lesson + en.exercises.length * POINTS.exercise + (questions + checks) * POINTS.retry;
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

describe('prompt checker', () => {
  const shared = SharedSchema.parse(loadShared());
  const missing = (exercise: string, prompt: string) =>
    shared.practice.exercises
      .find((e) => e.id === exercise)!
      .checks.filter((c) => !promptHas(prompt, c.match))
      .map((c) => c.id);

  it('ignores case, accents, curly apostrophes and special spaces', () => {
    expect(promptHas('RÉSUME ceci', ['resum'])).toBe(true);
    expect(promptHas('N’ajoute rien', ["n'ajoute"])).toBe(true);
    expect(promptHas('à 14\u202fh', ['14 ?h'])).toBe(true);
    expect(promptHas('Unlisted', ['list'])).toBe(false); // only the start of a word
  });
  it('accepts everyday wording, in both languages', () => {
    expect(missing('summarise-email', 'Tu peux synthétiser ce mail en 5 lignes pour ma collègue ? Elle veut les échéances.')).toEqual([]);
    expect(missing('summarise-email', 'sum up this email in 50 words for a colleague, with the deadlines')).toEqual([]);
    expect(missing('better-question', "Agis comme un traiteur. On est douze, dont 2 végétariens et 1 sans gluten, on a 1h. Fais une liste.")).toEqual([]);
    expect(missing('draft-improve', 'Tell the team, in a warm tone: Thursday meeting is at 2 pm in room 4, just this week')).toEqual([]);
    expect(missing('fact-check', "5 faits sur le télétravail pour ma réunion, avec les liens. Dis-moi si tu n'es pas sûr.")).toEqual([]);
    expect(missing('reusable-project', 'Each week: big priorities at the top, bullets, no jargon, use only my notes')).toEqual([]);
  });
  it('says what is missing', () => {
    expect(missing('draft-improve', 'Écris un message court : la réunion passe à 14 h')).toEqual(['where', 'scope']);
    expect(missing('fact-check', 'Donne-moi des faits sur le télétravail')).toEqual(['number', 'audience', 'sources', 'doubt']);
  });
});
