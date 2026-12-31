import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/map/map.component').then((m) => m.MapComponent),
    // Read by TripService. A child keeps the same map on screen from one journey to the next.
    children: [
      { path: '', pathMatch: 'full', children: [] },
      { path: 'route/:fromId/:toId', children: [] },
    ],
  },
  {
    path: 'not-found',
    loadComponent: () =>
      import('./features/not-found/not-found.component').then((m) => m.NotFoundComponent),
  },
  {
    path: '**',
    redirectTo: 'not-found',
  },
];
