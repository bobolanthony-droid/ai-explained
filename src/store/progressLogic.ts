/**
 * Progress rules as pure functions (no storage, no React), so they are easy to test.
 *
 * Everything is keyed by content ID ("not-late", "prompt"), never by language,
 * so switching language never loses progress.
 */

export type WelcomeAnswers = {
  feeling?: 'curious' | 'overwhelmed' | 'sceptical' | 'behind';
  used?: 'never' | 'once' | 'often';
  time?: 'five' | 'fifteen' | 'more';
};

/** Wrong so far, right after a wrong try, or right the first time. */
export type Answer = 'missed' | 'retry' | 'first';

export type Progress = {
  /** lessonId -> date it was finished (YYYY-MM-DD). */
  completed: Record<string, string>;
  /** The lesson most recently opened. */
  lastLesson: string | null;
  /** "lesson:not-late" or "term:prompt". */
  bookmarks: string[];
  /** lessonId -> the user's own notes. */
  notes: Record<string, string>;
  /** exerciseId -> date it was tried (YYYY-MM-DD). */
  exercises: Record<string, string>;
  /** Ticked steps of the 30-day plan ("week-1"...). */
  plan: string[];
  /** Answers to questions, keyed by quizKey() / writeKey(). Points come from these. */
  answers: Record<string, Answer>;
  /** Levels (module ids) the user chose to open early. */
  unlocked: string[];
  welcome: WelcomeAnswers & { done: boolean };
};

export const EMPTY_PROGRESS: Progress = {
  completed: {},
  lastLesson: null,
  bookmarks: [],
  notes: {},
  exercises: {},
  plan: [],
  answers: {},
  unlocked: [],
  welcome: { done: false },
};

export type BookmarkKind = 'lesson' | 'term';
export const bookmarkKey = (kind: BookmarkKind, id: string) => `${kind}:${id}`;

/** Add the item if absent, remove it if present. */
export function toggle(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export function doneCount(order: string[], completed: Progress['completed']): number {
  return order.filter((id) => id in completed).length;
}

export type StepStatus = 'done' | 'next' | 'todo';

/** Status of each step on the journey. Exactly one step is "next" until all are done. */
export function journey(order: string[], completed: Progress['completed']): Record<string, StepStatus> {
  const next = order.find((id) => !(id in completed));
  return Object.fromEntries(
    order.map((id) => [id, id in completed ? 'done' : id === next ? 'next' : 'todo']),
  );
}

export type Resume =
  | { kind: 'start' | 'continue' | 'next'; lessonId: string }
  /** The next lesson exists on the path but is not written yet. */
  | { kind: 'soon'; lessonId: string }
  | { kind: 'finished' };

/**
 * What the "Continue where you left off" card should offer.
 * @param available lessons whose text is written
 */
export function resume(order: string[], available: Set<string>, p: Pick<Progress, 'completed' | 'lastLesson'>): Resume {
  // Opened but not finished: go back to it.
  if (p.lastLesson && available.has(p.lastLesson) && !(p.lastLesson in p.completed)) {
    return { kind: 'continue', lessonId: p.lastLesson };
  }
  const next = order.find((id) => !(id in p.completed));
  if (!next) return { kind: 'finished' };
  if (!available.has(next)) return { kind: 'soon', lessonId: next };
  const started = p.lastLesson !== null || Object.keys(p.completed).length > 0;
  return { kind: started ? 'next' : 'start', lessonId: next };
}

/** The lesson after this one on the path, if any. */
export function lessonAfter(order: string[], lessonId: string): string | null {
  const i = order.indexOf(lessonId);
  return i >= 0 && i < order.length - 1 ? order[i + 1] : null;
}

// ---------- Levels ----------

export type Level = { id: string; lessons: string[] };

/** Position of the level a lesson belongs to (0 = first), or -1. */
export function levelOf(levels: Level[], lessonId: string): number {
  return levels.findIndex((l) => l.lessons.includes(lessonId));
}

/**
 * How many levels are open, counting from the first.
 * Finishing every lesson of a level opens the next one. Levels already
 * reached (opened early, or with a lesson started before levels existed)
 * stay open, along with everything before them.
 */
export function openLevelCount(levels: Level[], p: Pick<Progress, 'completed' | 'unlocked' | 'lastLesson'>): number {
  let open = 1;
  levels.forEach((level, i) => {
    const reached = p.unlocked.includes(level.id) || level.lessons.some((id) => id in p.completed || id === p.lastLesson);
    const finished = level.lessons.every((id) => id in p.completed);
    if (reached) open = Math.max(open, i + 1);
    if (finished) open = Math.max(open, i + 2);
  });
  return Math.min(open, levels.length);
}

/** What to do after a lesson: the next one if it is open and new, else the first unfinished one. */
export function stepAfter(levels: Level[], lessonId: string, p: Pick<Progress, 'completed' | 'unlocked' | 'lastLesson'>): string | null {
  const order = levels.flatMap((l) => l.lessons);
  const after = lessonAfter(order, lessonId);
  if (after && !(after in p.completed) && levelOf(levels, after) < openLevelCount(levels, p)) return after;
  return order.find((id) => !(id in p.completed)) ?? null;
}

// ---------- Points and ranks ----------

export const quizKey = (lessonId: string, question: number) => `quiz:${lessonId}:${question}`;
/** An ingredient the app found in the prompt written for an exercise. */
export const writeKey = (exerciseId: string, checkId: string) => `write:${exerciseId}:${checkId}`;

/** Points are worked out from saved progress, never stored, and can only go up. */
export const POINTS = { lesson: 20, exercise: 20, first: 10, retry: 5, missed: 0 } as const;

/** The result to save after an answer. A right answer is final. */
export function answerResult(before: Answer | undefined, right: boolean): Answer {
  if (before === 'first' || before === 'retry') return before;
  if (!right) return 'missed';
  return before === 'missed' ? 'retry' : 'first';
}

type Scored = Pick<Progress, 'completed' | 'exercises' | 'answers'>;

export function totalPoints(p: Scored): number {
  return (
    Object.keys(p.completed).length * POINTS.lesson +
    Object.keys(p.exercises).length * POINTS.exercise +
    Object.values(p.answers).reduce((sum, a) => sum + POINTS[a], 0)
  );
}

/** Points earned in one lesson: finishing it, plus its quick check. */
export function lessonPoints(p: Scored, lessonId: string): number {
  const quiz = Object.entries(p.answers).filter(([key]) => key.startsWith(`quiz:${lessonId}:`));
  return (lessonId in p.completed ? POINTS.lesson : 0) + quiz.reduce((sum, [, a]) => sum + POINTS[a], 0);
}

/** Ranks, lowest first. Names are in ui.json (points.ranks). */
export const RANKS = [
  { id: 'curious', from: 0 },
  { id: 'exploring', from: 80 },
  { id: 'at-ease', from: 180 },
  { id: 'confident', from: 300 },
  // Reachable by anyone who finishes everything, even with a wrong try on every question.
  { id: 'guide', from: 420 },
] as const;

export function rankFor(points: number) {
  const index = RANKS.findLastIndex((r) => points >= r.from);
  const rank = RANKS[index];
  const next = index < RANKS.length - 1 ? RANKS[index + 1] : null;
  return {
    rank,
    next,
    /** Points still needed for the next rank. */
    toNext: next ? next.from - points : 0,
    /** 0 to 1: how far along this rank is. */
    fraction: next ? (points - rank.from) / (next.from - rank.from) : 1,
  };
}

/** The lesson where regular AI users may prefer to begin. */
export const PROMPT_LESSON = 'good-prompt';

/**
 * Suggested starting lesson from the welcome questions.
 * People who already use AI fairly often can jump to the prompt lesson;
 * everyone else starts at the beginning. Falls back to the first lesson
 * if the suggested one is not written yet.
 */
export function suggestStart(answers: WelcomeAnswers, order: string[], available: Set<string>): string {
  const wanted = answers.used === 'often' ? PROMPT_LESSON : order[0];
  return available.has(wanted) ? wanted : order[0];
}
