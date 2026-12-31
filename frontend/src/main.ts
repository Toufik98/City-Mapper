import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// Written in index.html, so that it can be shown even when this file is missing
const notStarted = document.getElementById('not-started');

bootstrapApplication(App, appConfig)
  .then(() => notStarted?.remove())
  .catch((err) => {
    console.error(err);
    if (notStarted) notStarted.hidden = false;
  });
