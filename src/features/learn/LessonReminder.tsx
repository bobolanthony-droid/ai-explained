import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ChevronIcon } from '@/components/icons';
import { useProgress } from '@/store/progress';
import { doneCount, resume } from '@/store/progressLogic';
import { useLessons } from './useLessons';

/** The first screen of each tab other than Learn. */
const TAB_HOMES = ['/practice', '/prompts', '/glossary', '/me'];

/**
 * "5 lessons left. Next: ..." at the top of the other tabs, so nobody forgets
 * the path while exploring. One quiet line; gone once every lesson is done.
 */
export function LessonReminder({ pathname }: { pathname: string }) {
  const { t } = useTranslation();
  const { order, available, byId } = useLessons();
  const progress = useProgress();
  if (!TAB_HOMES.includes(pathname)) return null;

  const target = resume(order, available, progress);
  if (target.kind === 'finished' || target.kind === 'soon') return null;
  const left = order.length - doneCount(order, progress.completed);

  return (
    <Link
      to={`/learn/${target.lessonId}`}
      className="bg-primary-soft mb-6 flex min-h-14 items-center justify-between gap-3 rounded-2xl px-5 py-3"
    >
      <span>
        <span className="text-primary block text-sm font-extrabold">{t('learn.remaining', { count: left })}</span>
        <span className="block leading-snug font-semibold">
          {t('learn.remainingNext', { title: byId.get(target.lessonId)!.title })}
        </span>
      </span>
      <ChevronIcon />
    </Link>
  );
}
