import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { shared } from 'virtual:content-index';
import { RichText } from '@/components/RichText';
import { CheckIcon } from '@/components/icons';
import { markExerciseTried, recordAnswer, useProgress } from '@/store/progress';
import { POINTS, spotKey } from '@/store/progressLogic';
import { type ExerciseView, useExercises } from './useExercises';

/**
 * A made-up AI answer with planted mistakes. Tap a line and the app corrects it
 * at once, and says why. Mistakes found are saved; a wrong tap costs nothing
 * except that the next find is worth a little less.
 * Finding every mistake finishes the exercise.
 */
export function SpotTheMistakes({ exercise }: { exercise: ExerciseView }) {
  const { t } = useTranslation();
  const { exercises } = useExercises();
  const answers = useProgress((s) => s.answers);
  const [cleared, setCleared] = useState<Set<string>>(new Set()); // correct lines that were tapped
  const [stumbled, setStumbled] = useState(false);

  const { parts } = exercise.spot;
  const resultOf = (partId: string) => {
    const a = answers[spotKey(exercise.id, partId)];
    return a === 'first' || a === 'retry' ? a : undefined;
  };
  const mistakes = parts.filter((p) => p.mistake);
  const found = mistakes.filter((p) => resultOf(p.id)).length;
  const allFound = found === mistakes.length;

  const source = shared.practice.exercises.find((e) => e.id === exercise.id)!.spotPrompt;
  const request = source === 'better' ? exercise.better.prompt : exercise.starterPrompt;
  const nextExercise = exercises[exercises.findIndex((e) => e.id === exercise.id) + 1];

  const tap = (part: (typeof parts)[number]) => {
    if (!part.mistake) {
      setCleared(new Set(cleared).add(part.id));
      setStumbled(true);
      return;
    }
    if (resultOf(part.id)) return;
    const key = spotKey(exercise.id, part.id);
    if (stumbled) recordAnswer(key, false);
    recordAnswer(key, true);
    setStumbled(false);
    if (found + 1 === mistakes.length) markExerciseTried(exercise.id);
  };

  return (
    <>
      <p className="text-lg">{exercise.spot.intro}</p>
      <details className="mt-2">
        <summary className="text-primary min-h-11 cursor-pointer py-2 font-bold">{t('practice.spotSource')}</summary>
        <div className="bg-soft space-y-4 rounded-2xl p-4 whitespace-pre-line">
          <p>{request}</p>
          {exercise.sampleText && <p className="border-line-strong border-t pt-4">{exercise.sampleText}</p>}
        </div>
      </details>

      <ul className="mt-3 space-y-2">
        {parts.map((part) => {
          const result = part.mistake ? resultOf(part.id) : undefined;
          // Once the exercise is finished, every explanation is shown.
          const open = result !== undefined || cleared.has(part.id) || (allFound && !part.mistake);
          return (
            <li key={part.id}>
              <button
                type="button"
                aria-pressed={open}
                onClick={() => tap(part)}
                className={`bg-surface flex min-h-14 w-full items-center rounded-2xl border px-4 py-3 text-left text-lg ${
                  result ? 'border-accent-ink border-2' : open ? 'border-primary border-2' : 'border-line-strong'
                }`}
              >
                <span className={result ? 'decoration-accent-ink line-through decoration-2' : ''}>
                  <RichText text={part.text} />
                </span>
              </button>
              {/* role=status: the correction is read aloud when it appears. */}
              <div role="status">
                {open && (
                  <div className={`mt-2 mb-4 rounded-2xl p-4 ${result ? 'bg-accent-soft' : 'bg-primary-soft'}`}>
                    <p className={`eyebrow flex flex-wrap items-center gap-x-2 ${result ? 'text-accent-ink' : 'text-primary'}`}>
                      {result ? t('practice.spotRight') : t('practice.spotWrong')}
                      {result && <span>{t('points.plus', { count: POINTS[result] })}</span>}
                    </p>
                    <p className="mt-1">{part.why}</p>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <p role="status" className="mt-4 font-bold">
        {t('practice.spotFound', { found, total: mistakes.length })}
      </p>

      {allFound && (
        <div className="bg-primary-soft mt-4 rounded-3xl p-5">
          <p className="text-primary flex items-center gap-2 text-lg font-extrabold">
            <CheckIcon />
            {t('practice.spotDone')} · {t('points.plus', { count: POINTS.exercise })}
          </p>
          <p className="mt-1">{t('practice.spotDoneBody')}</p>
          <Link to={nextExercise ? `/practice/${nextExercise.id}` : '/practice'} className="btn btn-primary mt-4 w-full">
            {nextExercise ? t('practice.nextExercise', { title: nextExercise.title }) : t('practice.allExercises')}
          </Link>
        </div>
      )}
    </>
  );
}
