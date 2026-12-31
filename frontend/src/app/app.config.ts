import { ApplicationConfig, importProvidersFrom, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';
import { Store, provideStore } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { provideStoreDevtools } from '@ngrx/store-devtools';
import { TranslateModule, TranslateService, provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';

import { routes } from './app.routes';
import { stationReducer, stationFeatureKey } from './store/station/station.reducer';
import { routeReducer, routeFeatureKey } from './store/route/route.reducer';
import { uiReducer, uiFeatureKey } from './store/ui/ui.reducer';
import { retryOnce } from './core/utils/retry-once';
import { selectLanguage } from './store/ui/ui.selectors';
import { StationEffects } from './store/station/station.effects';
import { RouteEffects } from './store/route/route.effects';
import { environment } from '../environments/environment';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withInterceptors([retryOnce])),
    provideAnimations(),

    // NgRx Store
    provideStore({
      [stationFeatureKey]: stationReducer,
      [routeFeatureKey]: routeReducer,
      [uiFeatureKey]: uiReducer,
    }),
    provideEffects([StationEffects, RouteEffects]),
    provideStoreDevtools({
      maxAge: 25,
      logOnly: environment.production,
    }),

    // i18n — order matters: provideTranslateService registers the NoOp loader,
    // then provideTranslateHttpLoader overrides it with the HTTP loader.
    importProvidersFrom(TranslateModule),
    // No fallback language: both files have the same keys, and texts would wait for its file too.
    provideTranslateService(),
    provideTranslateHttpLoader({ prefix: './assets/i18n/', suffix: '.json' }),
    // Without its texts the application would only show their keys: better not to start, which main.ts reports
    provideAppInitializer(() => inject(TranslateService).use(inject(Store).selectSignal(selectLanguage)())),
  ],
};
