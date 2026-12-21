import { useTranslation } from 'react-i18next';
import { useProgress } from '@/store/progress';
import { POINTS, rankFor, totalPoints } from '@/store/progressLogic';

/**
 * Rank, points and how far the next rank is.
 * Points only ever go up: no streaks, no timers, no comparing with others.
 * @param explain also show how points are earned (Me tab)
 */
export function RankCard({ explain = false, className = '' }: { explain?: boolean; className?: string }) {
  const { t } = useTranslation();
  const points = useProgress(totalPoints);
  const { rank, next, toNext, fraction } = rankFor(points);
  return (
    <section className={`card ${className}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-lg font-extrabold">
          <span className="eyebrow text-accent-ink block">{t('points.rank')}</span>
          {t(`points.ranks.${rank.id}`)}
        </h2>
        <p className="font-bold">{t('points.count', { count: points })}</p>
      </div>
      {/* Decorative: the sentence below says the same thing. */}
      <div aria-hidden="true" className="bg-soft mt-3 h-3 overflow-hidden rounded-full">
        <div className="bg-accent h-full rounded-full transition-[width] duration-500" style={{ width: `${fraction * 100}%` }} />
      </div>
      <p className="text-ink-soft mt-2 text-sm">
        {next ? t('points.toNext', { count: toNext, rank: t(`points.ranks.${next.id}`) }) : t('points.top')}
      </p>
      {explain && (
        <details className="mt-2">
          <summary className="text-primary min-h-11 cursor-pointer py-2 font-bold">{t('points.howTitle')}</summary>
          <ul className="list-disc space-y-1 pl-5">
            {(t('points.how', { returnObjects: true, ...POINTS }) as string[]).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
