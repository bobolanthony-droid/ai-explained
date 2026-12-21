import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { CopyButton } from '@/components/CopyButton';
import { Page } from '@/components/Page';
import { PromptBox } from '@/components/PromptBox';
import { RichText } from '@/components/RichText';
import { CheckIcon } from '@/components/icons';
import { NotFound } from '@/features/NotFound';
import { usePrompts } from '@/store/prompts';
import { PromptWriter } from './PromptWriter';
import { SafetyNote } from './SafetyNote';
import { useExercises } from './useExercises';

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-2xl leading-tight font-semibold">
        <span className="text-accent-ink">{number}. </span>
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/**
 * One exercise: read a situation, write the prompt, get it checked on the spot.
 * Trying the prompt in a real AI tool comes last and is optional.
 */
export function ExercisePage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const { byId } = useExercises();
  const exercise = id ? byId.get(id) : undefined;
  const mine = usePrompts((s) => (id ? (s.practice[id] ?? '') : '')).trim();

  if (!exercise) return <NotFound />;

  return (
    <Page title={exercise.title} back="/practice" kicker={t('learn.minutes', { n: exercise.minutes })}>
      <p className="mt-3 text-xl leading-snug font-semibold">{exercise.goal}</p>

      <Step number={1} title={t('practice.situation')}>
        <div className="space-y-3 text-lg">
          {exercise.situation.map((p, i) => (
            <p key={i}>
              <RichText text={p} />
            </p>
          ))}
        </div>
        <div className="bg-soft mt-4 rounded-2xl p-4">
          <p className="text-ink-soft text-sm font-bold">{t('practice.weak')}</p>
          <p className="mt-1">{exercise.weak}</p>
        </div>
      </Step>

      <Step number={2} title={t('practice.write')}>
        {/* key: a fresh result when moving straight on to the next exercise. */}
        <PromptWriter key={exercise.id} exercise={exercise} />
      </Step>

      <Step number={3} title={t('practice.try')}>
        <p className="text-ink-soft mb-3">{t('practice.tryIntro')}</p>
        {mine && <CopyButton text={mine} label={t('practice.copyMine')} primary />}
        <SafetyNote />
        {exercise.sampleText && (
          <>
            <h3 className="mt-6 text-lg font-extrabold">{t('practice.sample')}</h3>
            <p className="text-ink-soft mb-2">{t('practice.sampleHint')}</p>
            <PromptBox
              text={exercise.sampleText}
              pickOther={(c) => c.exercises.find((e) => e.id === exercise.id)?.sampleText}
            />
          </>
        )}
        <h3 className="mt-6 text-lg font-extrabold">{t('practice.good')}</h3>
        <ul className="mt-2 space-y-3 text-lg">
          {exercise.good.map((line, i) => (
            <li key={i} className="flex gap-3">
              <span className="text-primary mt-1">
                <CheckIcon />
              </span>
              <span>
                <RichText text={line} />
              </span>
            </li>
          ))}
        </ul>
        <h3 className="mt-6 text-lg font-extrabold">{t('practice.next')}</h3>
        <p className="mt-1 text-lg">
          <RichText text={exercise.next} />
        </p>
      </Step>
    </Page>
  );
}
