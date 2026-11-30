import { provideOpscendTesting } from '../../testing/test-providers';
import { TestBed } from '@angular/core/testing';
import { HttpInterceptorFn } from '@angular/common/http';

import { tenantInterceptor } from './tenant-interceptor';

describe('tenantInterceptor', () => {
  const interceptor: HttpInterceptorFn = (req, next) => 
    TestBed.runInInjectionContext(() => tenantInterceptor(req, next));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: provideOpscendTesting(),});
  });

  it('should be created', () => {
    expect(interceptor).toBeTruthy();
  });
});
