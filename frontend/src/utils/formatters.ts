import type { TopicStatus } from '../types/api';

export function formatMinutes(totalMinutes: number): string {
  if (!totalMinutes || totalMinutes <= 0) return '0m';
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatStatusLabel(status: TopicStatus | string): string {
  switch (status) {
    case 'NotStarted':
      return 'Not Started';
    case 'NeedsPractice':
      return 'Needs Practice';
    case 'RevisionDue':
      return 'Revision Due';
    case 'HaveProblems':
      return 'Have Problems';
    default:
      return status.replace(/([a-z])([A-Z])/g, '$1 $2');
  }
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTimeShort(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function statusColorHex(status: TopicStatus): string {
  switch (status) {
    case 'NotStarted':
      return '#73809c';
    case 'Learning':
      return '#38bdf8';
    case 'NeedsPractice':
      return '#f59e0b';
    case 'RevisionDue':
      return '#c084fc';
    case 'Mastered':
      return '#5df0a8';
    case 'HaveProblems':
      return '#ff6b88';
  }
}
