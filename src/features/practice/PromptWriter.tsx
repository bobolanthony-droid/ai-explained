import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PromptBox } from '@/components/PromptBox';
import { CheckIcon } from '@/components/icons';
import { promptHas } from '@/content/promptCheck';
import { markExerciseTried, recordAnswer, useProgress } from '@/store/progress';
import { POINTS, writeKey } from '@/store/progressLogic';
import { savePrompt, setPracticeDraft, usePrompts } from '@/store/prompts';
import { type ExerciseView, useExercises } from './useExercises';

/**
 * The user writes a prompt; the app says which ingredients are in it and gives
 * a hint for each one it cannot find. They improve it and check again.
 *
 * Everything happens on the device. The checker only looks for words, so the
 * user can overrule it ("It is already there").
 */
export function PromptWriter({ exercise }: { exercise: ExerciseView }) {
  const { t } = useTranslation();
  const { exercises } = useExercises();
  const text = usePrompts((s) => s.practice[exercise.id] ?? '');
  const answers = useProgress((s) => s.answers);
  const alreadyDone = useProgress((s) => exercise.id in s.exercises);
  /** Ingredients present at the last check; null = not checked yet. */
  const [found, setFound] = useState<Set<string> | null>(null);
  const [empty, setEmpty] = useState(false);
  const [savedText, setSavedText] = useState<string | null>(null);

  const finishIfAll = (present: Set<string>) => {
    if (exercise.checks.every((c) => present.has(c.id))) markExerciseTried(exercise.id);
  };

  const check = () => {
    setEmpty(!text.trim());
    if (!text.trim()) return;
    const present = new Set(exercise.checks.filter((c) => promptHas(text, exercise.match[c.id])).map((c) => c.id));
    for (const c of exercise.checks) recordAnswer(writeKey(exercise.id, c.id), present.has(c.id));
    setFound(present);
    finishIfAll(present);
  };

  const overrule = (checkId: string) => {
    const present = new Set(found).add(checkId);
    recordAnswer(writeKey(exercise.id, checkId), true);
    setFound(present);
    finishIfAll(present);
  };

  const all = found?.size === exercise.checks.length;
  const nextExercise = exercises[exercises.findIndex((e) => e.id === exercise.id) + 1];

  return (
    <>
      <label htmlFor="practice-prompt" className="font-extrabold">
        {t('practice.writeLabel')}
      </label>
      <p id="practice-hint" className="text-ink-soft">
        {t('practice.writeHint')}
      </p>
      <textarea
        id="practice-prompt"
        aria-describedby="practice-hint"
        rows={6}
        value={text}
        onChange={(e) => setPracticeDraft(exercise.id, e.target.value)}
        placeholder={t('practice.writePlaceholder')}
        className="bg-surface border-line-strong placeholder:text-ink-soft mt-2 w-full rounded-2xl border p-4 text-lg"
      />
      <button type="button" onClick={check} className="btn btn-primary mt-3 min-h-14 w-full text-lg">
        {t('practice.check')}
      </button>
      <p role="alert" className="text-accent-ink font-bold empty:hidden [&:not(:empty)]:mt-3">
        {empty && t('practice.empty')}
      </p>

      {/* role=status: the count is read aloud after each check. */}
      <p role="status" className="text-lg font-extrabold empty:hidden [&:not(:empty)]:mt-6">
        {found && t('practice.score', { found: found.size, total: exercise.checks.length })}
      </p>
      {found && (
        <>
          <ul className="mt-3 space-y-2">
            {exercise.checks.map((c) => {
              const ok = found.has(c.id);
              const result = answers[writeKey(exercise.id, c.id)];
              return (
                <li key={c.id} className={`rounded-2xl p-4 ${ok ? 'bg-primary-soft' : 'bg-accent-soft'}`}>
                  <p className={`eyebrow flex flex-wrap items-center gap-x-2 ${ok ? 'text-primary' : 'text-accent-ink'}`}>
                    {ok && <CheckIcon />}
                    {ok ? t('practice.found') : t('practice.missing')}
                    {ok && result && <span>{t('points.plus', { count: POINTS[result] })}</span>}
                  </p>
                  <p className="text-lg font-extrabold">{c.label}</p>
                  {!ok && (
                    <>
                      <p className="mt-1">{c.hint}</p>
                      <button
                        type="button"
                        onClick={() => overrule(c.id)}
                        aria-label={`${t('practice.override')} (${c.label})`}
                        className="text-accent-ink min-h-11 text-sm font-bold underline"
                      >
                        {t('practice.override')}
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {!all && <p className="text-ink-soft mt-2 text-sm">{t('practice.honest')}</p>}

          {all && (
            <div className="card mt-4">
              <p className="text-primary flex items-start gap-2 text-lg font-extrabold">
                <CheckIcon />
                <span>
                  {t('practice.done')} · {t('points.plus', { count: POINTS.exercise })}
                </span>
              </p>
              <p className="mt-1">{t('practice.doneBody')}</p>
              <button
                type="button"
                disabled={savedText === text}
                onClick={() => {
                  savePrompt({ title: exercise.title, text });
                  setSavedText(text);
                }}
                className="btn btn-quiet mt-4 w-full"
              >
                {savedText === text && <CheckIcon />}
                {savedText === text ? t('practice.savedMine') : t('practice.saveMine')}
              </button>
            </div>
          )}
        </>
      )}

      {/* The example comes after a first try, so people write their own first. */}
      {(found || alreadyDone) && (
        <details className="mt-4">
          <summary className="text-primary min-h-11 cursor-pointer py-2 font-bold">{t('practice.example')}</summary>
          <p className="text-ink-soft mb-2">{t('practice.exampleNote')}</p>
          <PromptBox text={exercise.example} pickOther={(c) => c.exercises.find((e) => e.id === exercise.id)?.example} />
        </details>
      )}

      {all && (
        <Link to={nextExercise ? `/practice/${nextExercise.id}` : '/practice'} className="btn btn-primary mt-4 w-full">
          {nextExercise ? t('practice.nextExercise', { title: nextExercise.title }) : t('practice.allExercises')}
        </Link>
      )}
    </>
  );
}
