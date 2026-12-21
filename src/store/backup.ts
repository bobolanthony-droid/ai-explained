/** Export / import / reset of everything the app has saved on this device. */
import { EMPTY_PROGRESS } from './progressLogic';
import { EMPTY_PROMPTS } from './promptsLogic';
import { STORAGE_PREFIX } from './settings';

/** Minimal slice of localStorage, so tests can pass a fake. */
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

function ownKeys(store: Store): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k?.startsWith(STORAGE_PREFIX)) keys.push(k);
  }
  return keys;
}

export function exportData(store: Store = localStorage): string {
  const data: Record<string, unknown> = {};
  for (const key of ownKeys(store)) {
    const raw = store.getItem(key)!;
    try {
      data[key] = JSON.parse(raw);
    } catch {
      data[key] = raw;
    }
  }
  return JSON.stringify({ app: 'ai-explained', exportedAt: new Date().toISOString(), data }, null, 2);
}

export function clearData(store: Store = localStorage) {
  for (const key of ownKeys(store)) store.removeItem(key);
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : undefined);
/** Keeps only entries whose value is text (and, if given, one of `allowed`). */
const textRecord = (v: unknown, allowed?: string[]) =>
  isRecord(v)
    ? Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'string' && (!allowed || allowed.includes(x))))
    : undefined;

const oneOf = (v: unknown, allowed: string[]) => (typeof v === 'string' && allowed.includes(v) ? v : undefined);
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined);

/** Removes undefined values, so the app's own defaults fill the gaps. */
const known = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/**
 * One reader per saved store. Each keeps only fields of the expected type, so a
 * damaged or edited file can never leave the app unable to start.
 */
const READERS: Record<string, (s: Record<string, unknown>) => Record<string, unknown>> = {
  progress: (s) => ({
    ...EMPTY_PROGRESS,
    ...known({
      completed: textRecord(s.completed),
      lastLesson: typeof s.lastLesson === 'string' ? s.lastLesson : undefined,
      bookmarks: strings(s.bookmarks),
      notes: textRecord(s.notes),
      exercises: textRecord(s.exercises),
      plan: strings(s.plan),
      answers: textRecord(s.answers, ['missed', 'retry', 'first']),
      unlocked: strings(s.unlocked),
      welcome: isRecord(s.welcome) ? { ...textRecord(s.welcome), done: s.welcome.done === true } : undefined,
    }),
  }),
  prompts: (s) => ({
    ...EMPTY_PROMPTS,
    ...known({
      mine: Array.isArray(s.mine)
        ? s.mine.filter((p) => isRecord(p) && ['id', 'title', 'text', 'updated'].every((k) => typeof p[k] === 'string'))
        : undefined,
      favourites: strings(s.favourites),
      draft: textRecord(s.draft),
      practice: textRecord(s.practice),
    }),
  }),
  settings: (s) =>
    known({
      locale: typeof s.locale === 'string' ? s.locale : undefined, // unknown languages fall back to English
      theme: oneOf(s.theme, ['system', 'light', 'dark']),
      textSize: oneOf(s.textSize, ['standard', 'large', 'larger', 'largest']),
      reduceMotion: bool(s.reduceMotion),
      installHintDismissed: bool(s.installHintDismissed),
      languageSuggestionDismissed: bool(s.languageSuggestionDismissed),
    }),
};

/** Reads an exported file. Returns what to store, or null if it is not one of ours. */
export function parseExport(json: string): Record<string, string> | null {
  let file: unknown;
  try {
    file = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRecord(file) || file.app !== 'ai-explained' || !isRecord(file.data)) return null;
  const out: Record<string, string> = {};
  for (const [name, read] of Object.entries(READERS)) {
    const saved = file.data[STORAGE_PREFIX + name];
    if (isRecord(saved) && isRecord(saved.state)) {
      out[STORAGE_PREFIX + name] = JSON.stringify({ state: read(saved.state), version: 1 });
    }
  }
  return Object.keys(out).length ? out : null;
}

/** Replaces everything saved on this device with an exported file's contents. */
export function importData(entries: Record<string, string>, store: Store = localStorage) {
  clearData(store);
  for (const [key, value] of Object.entries(entries)) store.setItem(key, value);
}

export function downloadExport() {
  const url = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `ai-explained-data-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Import, then reload so every screen reads the new data. */
export function importAndRestart(entries: Record<string, string>) {
  importData(entries);
  window.location.assign(import.meta.env.BASE_URL);
}

export function resetData() {
  clearData();
  window.location.assign(import.meta.env.BASE_URL); // fresh start, back in the default language
}
