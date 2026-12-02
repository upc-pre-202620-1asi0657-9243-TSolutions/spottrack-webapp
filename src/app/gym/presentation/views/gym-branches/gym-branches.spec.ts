import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { GymBranchesComponent } from './gym-branches';
import { AdminGymStore } from '../../../application/admin-gym.store';
import { BranchStore } from '../../../application/branch.store';
import { ZoneStore } from '../../../application/zone.store';

describe('GymBranchesComponent validation', () => {
  const branchCreate = vi.fn();
  const zoneCreate = vi.fn();

  function create(): GymBranchesComponent {
    TestBed.configureTestingModule({
      imports: [GymBranchesComponent, TranslateModule.forRoot()],
      providers: [
        provideRouter([]),
        { provide: AdminGymStore, useValue: { primaryGym: signal({ gymId: 'gym-1', name: 'Andes' }), load: () => undefined, error: signal(null) } },
        { provide: BranchStore, useValue: {
          branches: signal([]), loading: signal(false), error: signal(null), createError: signal(null), createLoading: signal(false),
          load: () => undefined, create: branchCreate, clearCreateError: () => undefined } },
        { provide: ZoneStore, useValue: {
          zones: signal([]), createError: signal(null), createLoading: signal(false),
          load: () => undefined, create: zoneCreate, clearCreateError: () => undefined } },
      ],
    });
    const fixture = TestBed.createComponent(GymBranchesComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => { branchCreate.mockReset(); zoneCreate.mockReset(); });

  it('says which branch field is missing instead of doing nothing', () => {
    const c = create();
    c.addBranch();
    expect(c.branchFormError()).toBe('branches.error.nameRequired');
    c.nameInput = 'Surco';
    c.addBranch();
    expect(c.branchFormError()).toBe('branches.error.addressRequired');
    expect(branchCreate).not.toHaveBeenCalled();
  });

  it('rejects a zone with a negative occupancy with a message', () => {
    const c = create();
    c.zoneNameInput = 'Cardio';
    c.zoneOccupancyInput = -4;
    c.addZone('br-1');
    expect(c.zoneFormError()).toBe('branches.zones.error.occupancyInvalid');
    expect(zoneCreate).not.toHaveBeenCalled();
  });

  it('creates the zone once the fields are valid', () => {
    const c = create();
    c.zoneNameInput = 'Cardio';
    c.zoneOccupancyInput = 20;
    c.addZone('br-1');
    expect(c.zoneFormError()).toBeNull();
    expect(zoneCreate).toHaveBeenCalledWith('gym-1', 'br-1', 'Cardio', 20);
  });
});
