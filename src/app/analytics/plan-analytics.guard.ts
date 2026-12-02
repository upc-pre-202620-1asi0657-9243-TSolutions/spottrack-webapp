import { inject, Injector } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { toObservable } from '@angular/core/rxjs-interop';
import { filter, map, take } from 'rxjs';
import { MembershipStore } from '../membership/application/membership.store';
import { tierIncludesAnalytics } from '../shared/application/plan-features.data';

/**
 * Analytics and financial impact are not part of the BASIC plan: those admins land on the
 * membership page with an upgrade notice instead.
 */
export const planAnalyticsGuard: CanActivateFn = () => {
  const store    = inject(MembershipStore);
  const router   = inject(Router);
  const injector = inject(Injector);

  const check = () => tierIncludesAnalytics(store.myMembership()?.membershipTier)
    ? true
    : router.createUrlTree(['/membership'], { queryParams: { locked: 'analytics' } });

  if (store.myMembership()) return check();
  if (!store.membershipLoading()) store.loadMyMembership();

  return toObservable(store.membershipLoading, { injector }).pipe(
    filter(loading => !loading),
    take(1),
    map(check),
  );
};
