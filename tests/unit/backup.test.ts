import { describe, expect, it } from 'vitest';
import { clearData, exportData, importData, parseExport } from '../../src/store/backup';

/** A tiny in-memory stand-in for localStorage. */
function fakeStore(initial: Record<string, string>) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    map,
  };
}

describe('backup', () => {
  it('exports only this app’s keys', () => {
    const store = fakeStore({ 'ai-explained:settings': '{"state":{"locale":"fr"}}', other: 'x' });
    const out = JSON.parse(exportData(store));
    expect(Object.keys(out.data)).toEqual(['ai-explained:settings']);
    expect(out.data['ai-explained:settings'].state.locale).toBe('fr');
  });
  it('reset removes only this app’s keys', () => {
    const store = fakeStore({ 'ai-explained:settings': '{}', 'ai-explained:progress': '{}', other: 'x' });
    clearData(store);
    expect([...store.map.keys()]).toEqual(['other']);
  });
  it('imports what it exported, replacing what was there', () => {
    const progress = { completed: { a: '2026-01-01' }, notes: { a: 'hi' }, answers: { 'quiz:a:0': 'first' }, welcome: { done: true } };
    const old = fakeStore({ 'ai-explained:progress': JSON.stringify({ state: progress, version: 1 }) });
    const fresh = fakeStore({ 'ai-explained:prompts': '{}', other: 'x' });
    importData(parseExport(exportData(old))!, fresh);
    expect([...fresh.map.keys()].sort()).toEqual(['ai-explained:progress', 'other']);
    expect(JSON.parse(fresh.getItem('ai-explained:progress')!).state).toMatchObject(progress);
  });
  it('refuses files that are not ours', () => {
    for (const bad of ['', 'hello', '[]', '{}', '{"app":"other","data":{}}', '{"app":"ai-explained","data":{}}']) {
      expect(parseExport(bad)).toBeNull();
    }
  });
  it('drops damaged values instead of breaking the app', () => {
    const state = { completed: { a: 5, b: '2026-01-01' }, bookmarks: 'oops', answers: { x: 'cheat', y: 'first' }, unlocked: [1, 'two'] };
    const out = parseExport(JSON.stringify({ app: 'ai-explained', data: { 'ai-explained:progress': { state }, 'ai-explained:evil': { state: {} } } }))!;
    expect(Object.keys(out)).toEqual(['ai-explained:progress']);
    expect(JSON.parse(out['ai-explained:progress']).state).toMatchObject({ completed: { b: '2026-01-01' }, bookmarks: [], answers: { y: 'first' }, unlocked: ['two'] });
  });
});
