import { Subscription } from 'rxjs';
import { autoRefresh } from './auto-refresh';

describe('autoRefresh', () => {
  let visibility: DocumentVisibilityState;
  let doc: Document;
  let ticks: number;
  let subscription: Subscription;
  let lastUpdate: Date | null;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
    visibility = 'visible';
    lastUpdate = new Date();
    const target = new EventTarget();
    doc = Object.assign(target, {}) as unknown as Document;
    Object.defineProperty(doc, 'visibilityState', { get: () => visibility });
    ticks = 0;
    subscription = autoRefresh(doc, () => lastUpdate, 60_000).subscribe(() => ticks++);
  });

  afterEach(() => {
    subscription.unsubscribe();
    vi.useRealTimers();
  });

  const setVisibility = (state: DocumentVisibilityState) => {
    visibility = state;
    doc.dispatchEvent(new Event('visibilitychange'));
  };

  it('refreshes every minute while the tab is visible', () => {
    vi.advanceTimersByTime(59_999);
    expect(ticks).toBe(0);
    vi.advanceTimersByTime(1);
    expect(ticks).toBe(1);
    vi.advanceTimersByTime(60_000);
    expect(ticks).toBe(2);
  });

  it('does not poll while the tab is hidden', () => {
    setVisibility('hidden');
    vi.advanceTimersByTime(180_000);
    expect(ticks).toBe(0);
  });

  it('catches up when the tab is shown again with stale figures', () => {
    setVisibility('hidden');
    vi.advanceTimersByTime(90_000);
    setVisibility('visible');
    expect(ticks).toBe(1);
  });

  it('does not refresh on showing the tab when the figures are recent', () => {
    setVisibility('hidden');
    vi.advanceTimersByTime(10_000);
    setVisibility('visible');
    expect(ticks).toBe(0);
  });

  it('stops once unsubscribed', () => {
    subscription.unsubscribe();
    vi.advanceTimersByTime(180_000);
    expect(ticks).toBe(0);
  });
});
