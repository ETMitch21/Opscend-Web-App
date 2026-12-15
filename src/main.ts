import { bootstrapApplication } from '@angular/platform-browser';

// Public widgets have their own minimal bootstrap; never initialize staff auth
// inside a merchant's website. Normal application navigation is unchanged.
const embedPath = /^\/gift-cards\/embed\/[a-z0-9-]{1,100}\/(purchase|balance|both)\/?$/;
const start = embedPath.test(window.location.pathname)
  ? import('./app/features/gift-cards/web-checkout/gift-card-embed-entry').then(m => m.bootstrapGiftCardEmbed())
  : Promise.all([import('./app/app'), import('./app/app.config')]).then(([{App}, {appConfig}]) => bootstrapApplication(App, appConfig));
start.catch(err => console.error(err));
