import type { Bean } from '@/data/types';

/** Words for a bag's grade, 1–5. */
export const GRADE_LABELS: Record<number, string> = {
  1: 'Didn’t like it',
  2: 'Not for me',
  3: 'It was OK',
  4: 'Liked it',
  5: 'Loved it',
};

export function gradeLabel(grade: number | undefined): string | undefined {
  return grade ? GRADE_LABELS[Math.round(grade)] : undefined;
}

const rebuyRank = (bean: Bean) => (bean.buyAgain === true ? 2 : bean.buyAgain === undefined ? 1 : 0);

/**
 * Best bags first: by grade (ungraded last), then the ones you'd buy again,
 * then newest first.
 */
export function byVerdict(a: Bean, b: Bean): number {
  return (b.grade ?? 0) - (a.grade ?? 0) || rebuyRank(b) - rebuyRank(a) || b.createdAt.localeCompare(a.createdAt);
}
