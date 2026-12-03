import type { Difficulty } from '../../shared/types';

export function formatTimerMs(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped === 0) return '0.0';
  if (clamped < 10000) {
    return (clamped / 1000).toFixed(1);
  }
  return String(Math.ceil(clamped / 1000));
}

export function difficultyLabelAr(d: Difficulty): string {
  switch (d) {
    case 'easy':
      return 'سهل';
    case 'medium':
      return 'متوسط';
    case 'hard':
      return 'صعب';
  }
}
