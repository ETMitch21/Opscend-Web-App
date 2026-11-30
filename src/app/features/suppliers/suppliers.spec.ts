import { provideOpscendTesting } from '../../testing/test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Suppliers } from './suppliers';

describe('Suppliers', () => {
  let component: Suppliers;
  let fixture: ComponentFixture<Suppliers>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: provideOpscendTesting(),
      imports: [Suppliers]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Suppliers);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
