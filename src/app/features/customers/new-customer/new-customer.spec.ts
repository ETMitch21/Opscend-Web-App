import { provideOpscendTesting } from '../../../testing/test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NewCustomer } from './new-customer';

describe('NewCustomer', () => {
  let component: NewCustomer;
  let fixture: ComponentFixture<NewCustomer>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: provideOpscendTesting(),
      imports: [NewCustomer]
    })
    .compileComponents();

    fixture = TestBed.createComponent(NewCustomer);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
