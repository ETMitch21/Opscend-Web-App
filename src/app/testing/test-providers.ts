import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { AppConfigService } from '../core/app-config/app-config.service';

export function provideOpscendTesting() {
  return [
    provideRouter([]),
    provideHttpClient(),
    provideHttpClientTesting(),
    {
      provide: AppConfigService,
      useValue: {
        config: {
          apiBase: 'https://api.example.invalid',
          mobilesentrixUrl: '',
          mobilesentrixConsumerName: '',
          mobilesentrixConsumerKey: '',
          mobilesentrixConsumerSecret: '',
          stripePublishableKey: '',
        },
        load: async () => {},
      },
    },
  ];
}
