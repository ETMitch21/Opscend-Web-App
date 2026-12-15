import { Component, inject, provideAppInitializer, provideZoneChangeDetection, ViewEncapsulation } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideRouter, RouterOutlet } from '@angular/router';
import { AppConfigService } from '../../../core/app-config/app-config.service';
import { GiftCardWebCheckout } from './web-checkout';

@Component({
  selector: 'app-root', standalone: true, imports: [RouterOutlet],
  template: '<router-outlet />', encapsulation: ViewEncapsulation.None,
  styles: [`html.gc-embed, html.gc-embed body { background: transparent; margin: 0; min-width: 0; color-scheme: light; } html.gc-embed app-root { display: block; min-height: 0; background: transparent; }`],
})
class GiftCardEmbedRoot {}

// Intentionally omit the staff authentication, tenant, session-idle, and theme
// initializers. Cross-site frames may have no access to browser storage.
export function bootstrapGiftCardEmbed() {
  document.documentElement.classList.add('gc-embed');
  return bootstrapApplication(GiftCardEmbedRoot, { providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideHttpClient(withXhr()),
    provideRouter([{ path: 'gift-cards/embed/:shopSlug/:mode', component: GiftCardWebCheckout }]),
    provideAppInitializer(() => inject(AppConfigService).load()),
  ] });
}
