import { provideOpscendTesting } from '../../testing/test-providers';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Repairs } from './repairs';

describe('Repairs', () => {
  let component: Repairs;
  let fixture: ComponentFixture<Repairs>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: provideOpscendTesting(),
      imports: [Repairs]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Repairs);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
