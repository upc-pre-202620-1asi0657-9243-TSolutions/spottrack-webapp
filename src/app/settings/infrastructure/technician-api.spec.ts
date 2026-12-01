import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TechnicianApi } from './technician-api';
import { AuthApiService } from '../../auth/infrastructure/auth-api.service';
import { MaintenanceApi } from '../../maintenance/infrastructure/maintenance-api';
import { environment } from '../../../environments/environment';

describe('Technician & Staff Account Endpoints', () => {
  let technicianApi: TechnicianApi;
  let authApi: AuthApiService;
  let maintenanceApi: MaintenanceApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    technicianApi  = TestBed.inject(TechnicianApi);
    authApi        = TestBed.inject(AuthApiService);
    maintenanceApi = TestBed.inject(MaintenanceApi);
    httpMock       = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('creates technician account via POST /api/v1/users/technicians', () => {
    let resolvedTechId = '';
    technicianApi.createTechnician({
      email: 'carlos.tech@spottrack.com',
      password: 'Password123!',
      firstName: 'Carlos',
      lastName: 'Ramirez',
    }).subscribe(res => (resolvedTechId = res.technicianId));

    const req = httpMock.expectOne(`${environment.apiBase}/users/technicians`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      email: 'carlos.tech@spottrack.com',
      password: 'Password123!',
      firstName: 'Carlos',
      lastName: 'Ramirez',
    });
    req.flush({
      id: 91,
      email: 'carlos.tech@spottrack.com',
      roles: ['ROLE_TECHNICIAN'],
      technicianId: 'tech-uuid-91',
    });

    expect(resolvedTechId).toBe('tech-uuid-91');
  });

  it('creates staff admin account via POST /api/v1/authentication/sign-up-staff', () => {
    let createdUsername = '';
    authApi.signUpStaff({
      username: 'manager@spottrack.com',
      password: 'Password123!',
      roles: ['ROLE_ADMIN'],
    }).subscribe(res => (createdUsername = res.username));

    const req = httpMock.expectOne(`${environment.apiBase}/authentication/sign-up-staff`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      username: 'manager@spottrack.com',
      password: 'Password123!',
      roles: ['ROLE_ADMIN'],
    });
    req.flush({ id: 92, username: 'manager@spottrack.com', token: '', roles: ['ROLE_ADMIN'] });

    expect(createdUsername).toBe('manager@spottrack.com');
  });

  it('fetches tickets assigned to the calling technician via GET /maintenance/tickets/assigned-to-me', () => {
    let count = 0;
    maintenanceApi.getAssignedTickets().subscribe(list => (count = list.length));

    const req = httpMock.expectOne(`${environment.apiBase}/maintenance/tickets/assigned-to-me`);
    expect(req.request.method).toBe('GET');
    req.flush([
      {
        id: 'ticket-1',
        maintenanceId: 'maint-1',
        equipmentId: 'eq-1',
        technicianId: 'tech-uuid-91',
        description: 'Motor overheating',
        priority: 'HIGH',
        type: 'CORRECTIVE',
        ticketStatus: 'OPEN',
        maintenanceStatus: 'PENDING',
        createdAt: '2026-11-30T10:00:00Z',
      },
    ]);

    expect(count).toBe(1);
  });
});
