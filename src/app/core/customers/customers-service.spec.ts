import { provideOpscendTesting } from '../../testing/test-providers';
import { TestBed } from '@angular/core/testing';

import { CustomersService } from './customers-services';

describe('Repairs', () => {
  let service: CustomersService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: provideOpscendTesting(),});
    service = TestBed.inject(CustomersService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
