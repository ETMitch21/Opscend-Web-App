import { provideOpscendTesting } from '../../testing/test-providers';
import { TestBed } from '@angular/core/testing';

import { RepairsService } from './repairs-service';

describe('Repairs', () => {
  let service: RepairsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: provideOpscendTesting(),});
    service = TestBed.inject(RepairsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
