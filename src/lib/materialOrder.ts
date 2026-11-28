import { Chapter, Material } from '../types';

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000 + Math.floor((maybe.nanoseconds || 0) / 1e6);
    }
  }
  return 0;
}

export function sortMaterialsSequentially(list: Material[], chapters: Chapter[]): Material[] {
  const chapterMap = new Map(chapters.map((c) => [c.id, c]));
  return [...list].sort((a, b) => {
    const chA = chapterMap.get(a.chapterId);
    const chB = chapterMap.get(b.chapterId);
    const numA = chA?.chapterNumber ?? a.chapterNumber ?? 9999;
    const numB = chB?.chapterNumber ?? b.chapterNumber ?? 9999;
    if (numA !== numB) return numA - numB;

    const timeA = toMillis(a.createdAt);
    const timeB = toMillis(b.createdAt);
    if (timeA > 0 && timeB > 0 && timeA !== timeB) return timeA - timeB;

    return a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
  });
}
