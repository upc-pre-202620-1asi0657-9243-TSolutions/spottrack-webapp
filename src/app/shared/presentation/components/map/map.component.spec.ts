import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { MapComponent } from './map.component';
import { ReservationStore } from '../../../../reservation/application/reservation.store';
import { EquipmentStore } from '../../../../gym/application/equipment.store';
import { BranchStore } from '../../../../gym/application/branch.store';
import { ZoneStore } from '../../../../gym/application/zone.store';
import { ActiveGymStore } from '../../../../auth/application/active-gym.store';
import { UsageHeatmapStore } from '../../../../analytics/application/usage-heatmap.store';
import { EquipmentWatchStore } from '../../../../notifications/application/equipment-watch.store';
import { AuthStore } from '../../../../auth/application/auth.store';
import { Equipment, EquipmentStatus, MuscleGroup } from '../../../../gym/domain/model/equipment.entity';

function machine(uuid: string, name: string, muscleGroup: MuscleGroup | undefined): Equipment {
  const eq = new Equipment({
    uuid, zoneId: 'z1', name, brand: 'Brand', model: 'M1',
    purchaseAmount: 100, purchaseCurrency: 'USD', status: EquipmentStatus.AVAILABLE,
    muscleGroup,
  });
  // The constructor defaults a missing group to FULL_BODY; force the "no value" case.
  if (muscleGroup === undefined) (eq as unknown as { _muscleGroup: unknown })._muscleGroup = undefined;
  return eq;
}

// Name and muscle group disagree on purpose for t2 (cardio-looking name, strength group)
// and t5 (lower-body name, cardio group): placement follows the name, the tag the group.
const INVENTORY = [
  machine('t1', 'Treadmill 01',      MuscleGroup.CARDIO),
  machine('t2', 'Treadmill Pro',     MuscleGroup.LEGS),
  machine('t3', 'Leg Press',         MuscleGroup.LEGS),
  machine('t4', 'Chest Press',       MuscleGroup.CHEST),
  machine('t5', 'Leg Curl Station',  MuscleGroup.CARDIO),
  machine('t6', 'Dumbbell Rack',     MuscleGroup.FULL_BODY),
  machine('t7', 'Mystery Machine',   undefined),
];
const ALL_UUIDS = INVENTORY.map(e => e.uuid);

describe('MapComponent tag filter', () => {
  let fixture: ComponentFixture<MapComponent>;
  let component: MapComponent;
  let root: HTMLElement;

  const settle = () => { fixture.detectChanges(); fixture.detectChanges(); };

  const chip = (filter: 'ALL' | 'CARDIO' | 'STRENGTH') =>
    [...root.querySelectorAll<HTMLButtonElement>('.tag-filter-bar .filter-chip')]
      [['ALL', 'CARDIO', 'STRENGTH'].indexOf(filter)];

  const clearButton = () => root.querySelector<HTMLButtonElement>('[data-testid="clear-filters"]');
  const counter = () => root.querySelector('[data-testid="machine-count"]')!.textContent!.trim();

  const pins = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const label = (el: HTMLElement) => el.querySelector('.pin-label')!.textContent!.trim();
  const hiddenLabels = (selector: string) =>
    pins(selector).filter(p => p.classList.contains('pin-filtered')).map(label).sort();
  const highlightedLabels = (selector: string) =>
    pins(selector).filter(p => p.classList.contains('pin-highlight')).map(label).sort();

  /** DOM order of every pin per zone grid, hidden ones included: it fixes the floor-plan flow. */
  const gridOrder = (selector: string) =>
    [...root.querySelectorAll('.zone-equipment-grid')].map(grid =>
      [...grid.querySelectorAll<HTMLElement>(selector)].map(label));

  const blobs = () => pins('.heat-blob-full');
  const norm = (v: string) => String(parseFloat(v));
  const blobPositions = () => blobs().map(b => `${norm(b.style.top)}|${norm(b.style.left)}`);
  const ambient = () => [
    component.zoneAmbient(component.cardioEquipment),
    component.zoneAmbient(component.freeWeightsEquipment),
    component.zoneAmbient(component.upperBodyEquipment),
    component.zoneAmbient(component.lowerBodyEquipment),
  ];

  beforeEach(() => {
    const reservationStub = {
      reservationError: signal<string | null>(null),
      activeReservations: signal([]),
      alternatives: signal([]),
      alternativesLoading: signal(false),
      alternativesError: signal<string | null>(null),
      clearError: vi.fn(), clearAlternatives: vi.fn(),
      loadAlternatives: vi.fn(), createReservation: vi.fn(),
    };
    const usageStub = {
      load: vi.fn(), setWindow: vi.fn(),
      window: signal('today'), loading: signal(false), hasUsage: signal(false),
      // Hot machine so the ambient gradients are not all the cold default.
      activeMinutesByUuid: signal<Record<string, number>>({ t1: 50, t3: 30, t4: 10 }),
      heatmap: signal(null),
    };

    TestBed.configureTestingModule({
      imports: [MapComponent, TranslateModule.forRoot()],
      providers: [
        { provide: ReservationStore, useValue: reservationStub },
        { provide: EquipmentStore, useValue: { equipment: signal(INVENTORY) } },
        { provide: BranchStore, useValue: {
          branches: signal([{ branchId: 'b1', name: 'Branch 1', address: null }]),
          loading: signal(false), error: signal<string | null>(null), load: vi.fn() } },
        { provide: ZoneStore, useValue: {
          zones: signal([{ zoneId: 'z1', zoneName: 'Zone 1', branchId: 'b1', maximumOccupancy: 50 }]),
          loading: signal(false), error: signal<string | null>(null), load: vi.fn() } },
        { provide: ActiveGymStore, useValue: { activeGym: signal({ gymId: 'g1' }) } },
        { provide: UsageHeatmapStore, useValue: usageStub },
        { provide: EquipmentWatchStore, useValue: { isWatching: () => false } },
        { provide: AuthStore, useValue: { isClient: () => true } },
      ],
    });
    fixture = TestBed.createComponent(MapComponent);
    component = fixture.componentInstance;
    root = fixture.nativeElement;
    settle();
  });

  describe('with "Todos"', () => {
    it('draws every machine, hiding none, even when name and muscle group disagree', () => {
      expect(pins('.blueprint-pin')).toHaveLength(INVENTORY.length);
      expect(hiddenLabels('.blueprint-pin')).toEqual([]);
      expect(highlightedLabels('.blueprint-pin')).toEqual([]);
      for (const uuid of ALL_UUIDS) expect(component.isShown(uuid)).toBe(true);
      expect(counter()).toBe('map.filter.count');
      expect(component.machineCount()).toEqual({ shown: 7, total: 7 });
      expect(clearButton()).toBeNull();
    });

    it('does the same in the heatmap view', () => {
      component.viewMode.set('HEATMAP');
      settle();
      expect(pins('.heat-ghost-pin')).toHaveLength(INVENTORY.length);
      expect(blobs()).toHaveLength(INVENTORY.length);
      expect(hiddenLabels('.heat-ghost-pin')).toEqual([]);
      expect(blobs().filter(b => b.classList.contains('heat-filtered'))).toHaveLength(0);
    });
  });

  describe('filtering by tag in the map view', () => {
    it('tags by muscle group, not by name', () => {
      component.setFilter('CARDIO');
      settle();
      expect(highlightedLabels('.blueprint-pin')).toEqual(['Leg Curl Station', 'Treadmill 01']);
      expect(hiddenLabels('.blueprint-pin')).toEqual(
        ['Chest Press', 'Dumbbell Rack', 'Leg Press', 'Mystery Machine', 'Treadmill Pro']);

      component.setFilter('STRENGTH');
      settle();
      expect(highlightedLabels('.blueprint-pin')).toEqual(['Chest Press', 'Leg Press', 'Treadmill Pro']);
      expect(hiddenLabels('.blueprint-pin')).toEqual(
        ['Dumbbell Rack', 'Leg Curl Station', 'Mystery Machine', 'Treadmill 01']);
    });

    it('hides FULL_BODY and untagged machines under any tag and shows them again with Todos', () => {
      for (const f of ['CARDIO', 'STRENGTH'] as const) {
        component.setFilter(f);
        settle();
        expect(component.isShown('t6')).toBe(false);
        expect(component.isShown('t7')).toBe(false);
      }
      component.setFilter('ALL');
      settle();
      expect(component.isShown('t6')).toBe(true);
      expect(component.isShown('t7')).toBe(true);
    });

    it('keeps every pin in place when filtering and clearing', () => {
      const before = gridOrder('.blueprint-pin');

      chip('STRENGTH').click();
      settle();
      expect(gridOrder('.blueprint-pin')).toEqual(before);
      expect(pins('.blueprint-pin')).toHaveLength(INVENTORY.length);

      clearButton()!.click();
      settle();
      expect(gridOrder('.blueprint-pin')).toEqual(before);
      expect(hiddenLabels('.blueprint-pin')).toEqual([]);
    });

    it('shows the filtered count and a "Limpiar filtros" button only while filtering', () => {
      chip('CARDIO').click();
      settle();
      expect(component.machineCount()).toEqual({ shown: 2, total: 7 });
      expect(clearButton()).not.toBeNull();

      clearButton()!.click();
      settle();
      expect(component.activeFilter()).toBe('ALL');
      expect(component.machineCount()).toEqual({ shown: 7, total: 7 });
      expect(clearButton()).toBeNull();
      expect(highlightedLabels('.blueprint-pin')).toEqual([]);
    });
  });

  describe('filtering by tag in the heatmap view', () => {
    beforeEach(() => {
      component.viewMode.set('HEATMAP');
      settle();
    });

    it('keeps pin order and every heat blob position when filtering and clearing', () => {
      const pinsBefore  = gridOrder('.heat-ghost-pin');
      const blobsBefore = blobPositions();

      chip('CARDIO').click();
      settle();
      expect(gridOrder('.heat-ghost-pin')).toEqual(pinsBefore);
      expect(blobPositions()).toEqual(blobsBefore);
      expect(blobs()).toHaveLength(INVENTORY.length);

      clearButton()!.click();
      settle();
      expect(gridOrder('.heat-ghost-pin')).toEqual(pinsBefore);
      expect(blobPositions()).toEqual(blobsBefore);
    });

    it('positions blobs with the original index and total, not the filtered ones', () => {
      chip('STRENGTH').click();
      settle();
      const lists = [
        ['CARDIO', component.cardioEquipment],
        ['FREE_WEIGHTS', component.freeWeightsEquipment],
        ['UPPER_BODY', component.upperBodyEquipment],
        ['LOWER_BODY', component.lowerBodyEquipment],
      ] as const;
      const expected = lists.flatMap(([zone, list]) =>
        list.map((_, i) => {
          const p = component.blueprintHeatPos(i, list.length, zone);
          return `${norm(p.top)}|${norm(p.left)}`;
        }));
      expect(blobPositions()).toEqual(expected);
      expect(component.cardioEquipment.map(e => e.eq.uuid)).toEqual(['t1', 't2']);
    });

    it('hides and highlights the heat spots and ghost pins that match', () => {
      chip('CARDIO').click();
      settle();
      expect(highlightedLabels('.heat-ghost-pin')).toEqual(['Leg Curl Station', 'Treadmill 01']);
      expect(hiddenLabels('.heat-ghost-pin')).toHaveLength(INVENTORY.length - 2);
      expect(blobs().filter(b => b.classList.contains('heat-filtered'))).toHaveLength(INVENTORY.length - 2);
    });

    it('shows the filter bar and keeps the machine count in sync', () => {
      chip('STRENGTH').click();
      settle();
      expect(root.querySelector('.tag-filter-bar')).not.toBeNull();
      expect(component.machineCount()).toEqual({ shown: 3, total: 7 });
    });
  });

  describe('occupancy figures', () => {
    it('keeps zoneAmbient and the stats computed from every machine', () => {
      component.viewMode.set('HEATMAP');
      settle();
      const ambientBefore = ambient();
      const stats = () => [component.availableCount, component.inUseCount, component.utilization];
      const statsBefore = stats();
      const heatBefore = { ...component.branchHeatByUuid() };

      for (const f of ['CARDIO', 'STRENGTH', 'ALL'] as const) {
        component.setFilter(f);
        settle();
        expect(ambient()).toEqual(ambientBefore);
        expect(stats()).toEqual(statsBefore);
        expect(component.branchHeatByUuid()).toEqual(heatBefore);
      }
    });
  });

  describe('interaction with hidden machines', () => {
    it('ignores clicks on a machine the filter hides', () => {
      component.setFilter('STRENGTH');
      settle();
      const hidden = pins('.blueprint-pin').find(p => label(p) === 'Treadmill 01')!;
      expect(hidden.getAttribute('aria-hidden')).toBe('true');
      hidden.click();
      settle();
      expect(component.selectedMachineId()).toBeNull();

      const shown = pins('.blueprint-pin').find(p => label(p) === 'Leg Press')!;
      shown.click();
      settle();
      expect(component.selectedMachineId()).toBe('t3');
    });

    it('closes the detail panel when the filter hides the open machine', () => {
      pins('.blueprint-pin').find(p => label(p) === 'Treadmill 01')!.click();
      settle();
      expect(component.selectedEquipment()?.eq.uuid).toBe('t1');

      component.setFilter('STRENGTH');
      settle();
      expect(component.selectedMachineId()).toBeNull();
      expect(component.selectedEquipment()).toBeNull();
    });

    it('keeps the detail panel open when the filter still shows the open machine', () => {
      pins('.blueprint-pin').find(p => label(p) === 'Leg Press')!.click();
      settle();
      component.setFilter('STRENGTH');
      settle();
      expect(component.selectedMachineId()).toBe('t3');
    });
  });

  describe('all-branches view', () => {
    it('neither filters nor highlights, and the filter returns when going back', () => {
      component.setFilter('STRENGTH');
      settle();

      component.viewMode.set('ALL_BRANCHES');
      settle();
      expect(root.querySelector('.tag-filter-bar')).toBeNull();
      expect(component.filterApplies()).toBe(false);
      for (const uuid of ALL_UUIDS) {
        expect(component.isShown(uuid)).toBe(true);
        expect(component.isHighlighted(uuid)).toBe(false);
      }
      expect(pins('.mini-pin')).toHaveLength(INVENTORY.length);

      component.viewMode.set('MAP');
      settle();
      expect(component.activeFilter()).toBe('STRENGTH');
      expect(highlightedLabels('.blueprint-pin')).toEqual(['Chest Press', 'Leg Press', 'Treadmill Pro']);

      component.viewMode.set('HEATMAP');
      settle();
      expect(component.activeFilter()).toBe('STRENGTH');
      expect(highlightedLabels('.heat-ghost-pin')).toEqual(['Chest Press', 'Leg Press', 'Treadmill Pro']);
    });
  });
});
