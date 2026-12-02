import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { NEVER } from 'rxjs';
import { EquipmentStore } from './equipment.store';
import { AdminGymStore } from './admin-gym.store';
import { ActiveGymStore } from '../../auth/application/active-gym.store';
import { AuthStore } from '../../auth/application/auth.store';
import { StompClient } from '../../shared/infrastructure/stomp-client';
import { environment } from '../../../environments/environment';

describe('EquipmentStore', () => {
  let http: HttpTestingController;
  const activeGym = signal<{ gymId: string } | null>(null);
  const isAdmin = signal(false);

  function setUp(): EquipmentStore {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: AuthStore, useValue: { isAdmin } },
        { provide: ActiveGymStore, useValue: { activeGym } },
        { provide: AdminGymStore, useValue: { myGyms: signal([]) } },
        { provide: StompClient, useValue: { watch: () => NEVER, connected: signal(false) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(EquipmentStore);
    TestBed.tick();
    return store;
  }

  afterEach(() => {
    http.verify();
    activeGym.set(null);
    isAdmin.set(false);
  });

  it('reads the admin equipment endpoint for an administrator', () => {
    isAdmin.set(true);
    setUp();
    http.expectOne(`${environment.apiBase}/equipments`).flush([]);
  });

  it('reads the active gym equipment for a client', () => {
    activeGym.set({ gymId: 'gym-1' });
    setUp();
    http.expectOne(r => r.url.includes('gym-1')).flush([]);
  });

  it('does not call the admin endpoint for a technician or a client without a gym', () => {
    const store = setUp();
    http.expectNone(`${environment.apiBase}/equipments`);
    expect(store.equipment()).toEqual([]);
    expect(store.loading()).toBe(false);
  });
});
