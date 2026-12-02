import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { firstValueFrom, isObservable, Observable } from 'rxjs';
import { planAnalyticsGuard } from './plan-analytics.guard';
import { MembershipStore } from '../membership/application/membership.store';
import { tierIncludesAnalytics } from '../shared/application/plan-features.data';

describe('planAnalyticsGuard', () => {
  function run(membership: { membershipTier: string } | null) {
    const myMembership = signal(membership);
    const membershipLoading = signal(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: MembershipStore, useValue: {
          myMembership, membershipLoading,
          loadMyMembership: () => { membershipLoading.set(true); myMembership.set({ membershipTier: 'BASIC' }); membershipLoading.set(false); },
        } },
      ],
    });
    return TestBed.runInInjectionContext(() => planAnalyticsGuard({} as never, {} as never));
  }

  async function resolve(result: unknown): Promise<unknown> {
    return isObservable(result) ? firstValueFrom(result as Observable<unknown>) : result;
  }

  it('lets MID and PLATINUM admins in', async () => {
    expect(await resolve(run({ membershipTier: 'MID' }))).toBe(true);
  });

  it('sends BASIC admins to the membership page with an upgrade notice', async () => {
    const result = await resolve(run({ membershipTier: 'BASIC' }));
    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/membership?locked=analytics');
  });

  it('maps plans to the analytics feature', () => {
    expect(tierIncludesAnalytics('BASIC')).toBe(false);
    expect(tierIncludesAnalytics('MID')).toBe(true);
    expect(tierIncludesAnalytics('PLATINUM')).toBe(true);
    expect(tierIncludesAnalytics(null)).toBe(true);
  });
});
