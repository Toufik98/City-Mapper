import { Routes } from '@angular/router';
import { MapUnavailableComponent } from './features/map/map-unavailable.component';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/map/map.component').then(
        (m) => m.MapComponent,
        // Without this, the router would give up and the journey would never open
        () => MapUnavailableComponent,
      ),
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
