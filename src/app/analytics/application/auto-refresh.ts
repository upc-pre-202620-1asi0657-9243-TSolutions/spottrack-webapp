import { filter, fromEvent, interval, map, merge, Observable } from 'rxjs';

/** How often a page showing live figures asks for them again. */
export const AUTO_REFRESH_MS = 60_000;

/**
 * Emits whenever figures on screen should be fetched again: every `periodMs` while the tab is visible, and as soon
 * as the tab is shown again if the last update is at least `periodMs` old. Nothing is emitted while the tab is
 * hidden, so a background tab never polls the backend.
 *
 * @param lastUpdate when the figures on screen were received, null while there are none yet
 */
export function autoRefresh(
  doc: Document,
  lastUpdate: () => Date | null,
  periodMs: number = AUTO_REFRESH_MS,
): Observable<void> {
  const visible = () => doc.visibilityState === 'visible';
  const stale = () => {
    const at = lastUpdate();
    return at !== null && Date.now() - at.getTime() >= periodMs;
  };
  return merge(
    interval(periodMs).pipe(filter(visible)),
    fromEvent(doc, 'visibilitychange').pipe(filter(() => visible() && stale())),
  ).pipe(map(() => undefined));
}
