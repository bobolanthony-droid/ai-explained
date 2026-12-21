import { useTranslation } from 'react-i18next';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Page } from '@/components/Page';
import { CheckIcon, ChevronIcon } from '@/components/icons';
import { useContent } from '@/i18n';
import { RankCard } from '@/features/points/RankCard';
import { useExercises } from '@/features/practice/useExercises';
import { useProgress } from '@/store/progress';
import { lessonPoints, levelOf, rankFor, stepAfter, totalPoints } from '@/store/progressLogic';
import { LEVELS, useLessons } from './useLessons';

/** Shown after a lesson: points earned, anything that opened, and one clear next step. */
export function CelebrationPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const content = useContent();
  const { byId, numberOf } = useLessons();
  const progress = useProgress();
  const exercises = useExercises().exercises.filter((ex) => ex.lesson === id && !(ex.id in progress.exercises));

  if (!(id in progress.completed) || !byId.has(id)) return <Navigate to={`/learn/${id}`} replace />;

  const earned = lessonPoints(progress, id);
  const total = totalPoints(progress);
  const rank = rankFor(total).rank;
  const newRank = rank.id !== rankFor(total - earned).rank.id;

  const level = levelOf(LEVELS, id);
  const opened = LEVELS[level].lessons.every((l) => l in progress.completed) ? LEVELS[level + 1] : undefined;

  const nextId = stepAfter(LEVELS, id, progress);
  const next = nextId ? byId.get(nextId) : undefined;

  return (
    <Page title={t('celebrate.title', { n: numberOf(id) })} heading={t('celebrate.heading')}>
      <div className="mt-4 flex items-center gap-4">
        <span aria-hidden="true" className="pop bg-primary text-primary-ink flex size-14 shrink-0 items-center justify-center rounded-full">
          <CheckIcon />
        </span>
        <div>
          <p className="text-lg leading-snug font-bold">{t('celebrate.title', { n: numberOf(id) })}</p>
          <p className="text-ink-soft">
            {t('celebrate.earned')} <strong className="text-accent-ink">{t('points.plus', { count: earned })}</strong>
          </p>
        </div>
      </div>

      {(newRank || opened) && (
        <ul className="bg-accent-soft mt-6 space-y-2 rounded-3xl p-5 text-lg font-bold">
          {newRank && <li>{t('celebrate.newRank', { rank: t(`points.ranks.${rank.id}`) })}</li>}
          {opened && (
            <li>
              {t('celebrate.opened', { n: level + 2 })}
              <span className="block text-base font-normal">{content.path.modules[opened.id].title}</span>
            </li>
          )}
        </ul>
      )}

      <RankCard className="mt-6" />

      {next ? (
        <section className="card bg-primary-soft mt-6 border-transparent">
          <h2 className="eyebrow text-primary">{t('celebrate.nextStep')}</h2>
          <p className="font-display mt-1 text-xl leading-snug font-semibold">{next.title}</p>
          <p className="text-ink-soft mt-1 text-sm">
            {t('learn.lessonNumber', { number: numberOf(next.id) })} · {t('learn.minutes', { n: next.minutes })}
          </p>
          <Link to={`/learn/${next.id}`} className="btn btn-primary mt-4 w-full">
            {t('learn.startButton')}
          </Link>
        </section>
      ) : (
        <section className="card bg-primary-soft mt-6 border-transparent">
          <h2 className="font-display text-xl font-semibold">{t('learn.finishedTitle')}</h2>
          <p className="mt-1">{t('learn.finishedBody')}</p>
        </section>
      )}

      {exercises.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-extrabold">{t('celebrate.practise')}</h2>
          <ul className="card divide-line mt-3 divide-y p-0">
            {exercises.map((ex) => (
              <li key={ex.id}>
                <Link to={`/practice/${ex.id}`} className="row-link">
                  {ex.title}
                  <ChevronIcon />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Link to="/" className="btn btn-quiet mt-6 w-full">
        {t('celebrate.journey')}
      </Link>
    </Page>
  );
}
