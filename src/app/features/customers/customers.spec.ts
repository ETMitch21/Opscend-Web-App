import { provideOpscendTesting } from '../../testing/test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CustomerComponent } from './customers';

describe('Customers', () => {
  let component: CustomerComponent;
  let fixture: ComponentFixture<CustomerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: provideOpscendTesting(),
      imports: [CustomerComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CustomerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
