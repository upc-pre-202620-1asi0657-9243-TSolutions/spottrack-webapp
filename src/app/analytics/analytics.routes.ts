import { Routes } from '@angular/router';
import { planAnalyticsGuard } from './plan-analytics.guard';

export const analyticsRoutes: Routes = [
  {
    path: 'analytics',
    canActivate: [planAnalyticsGuard],
    loadComponent: () =>
      import('./presentation/views/analytics').then(m => m.AnalyticsComponent),
  },
  {
    path: 'financial-impact',
    canActivate: [planAnalyticsGuard],
    loadComponent: () =>
      import('./presentation/views/financial-impact/financial-impact.component').then(
        m => m.FinancialImpactComponent
      ),
  },
];
