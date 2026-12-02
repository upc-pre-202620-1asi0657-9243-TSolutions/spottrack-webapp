import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { ReservationListComponent } from './reservation-list.component';
import { ReservationStore } from '../../../application/reservation.store';

describe('ReservationListComponent new reservation modal', () => {
  const creating = signal(false);
  const reservationError = signal<string | null>(null);

  function create() {
    const store = {
      activeReservations: signal([]), availableEquipment: signal([]), expiredReservations: signal([]),
      history: signal([]), historyLoading: signal(false), reservationError, creating,
      hasActiveReservation: signal(false),
      loadHistory: () => undefined, clearError: () => reservationError.set(null),
      createReservation: () => creating.set(true),
      formatTimer: () => '00:00', getEquipmentName: (id: string) => id, timeRemainingSeconds: () => 0,
    };
    TestBed.configureTestingModule({
      imports: [ReservationListComponent, TranslateModule.forRoot()],
      providers: [provideRouter([]), { provide: ReservationStore, useValue: store }],
    });
    const fixture = TestBed.createComponent(ReservationListComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  afterEach(() => { creating.set(false); reservationError.set(null); });

  it('closes after the reservation is created, every time', () => {
    const component = create();
    for (let i = 0; i < 2; i++) {
      component.openModal('eq-1');
      component.createReservation();
      TestBed.tick();
      expect(component.showModal()).toBe(true);
      creating.set(false);
      TestBed.tick();
      expect(component.showModal()).toBe(false);
    }
  });

  it('stays open to show the error when the reservation fails', () => {
    const component = create();
    component.openModal('eq-1');
    component.createReservation();
    TestBed.tick();
    reservationError.set('reservation.error.generic');
    creating.set(false);
    TestBed.tick();
    expect(component.showModal()).toBe(true);
  });
});
