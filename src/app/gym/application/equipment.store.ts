import { computed, DestroyRef, effect, inject, Injectable, Injector, signal, untracked } from '@angular/core';
import { Observable, of, retry } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Equipment, EquipmentStatus } from '../domain/model/equipment.entity';
import { EquipmentApi, EquipmentDetails } from '../infrastructure/equipment-api';
import { ActiveGymStore } from '../../auth/application/active-gym.store';
import { AdminGymStore } from './admin-gym.store';
import { StompClient } from '../../shared/infrastructure/stomp-client';
import { AuthStore } from '../../auth/application/auth.store';

/** Payload of /topic/gyms/{gymId}/equipment. */
interface EquipmentStatusMessage {
  equipmentId: string;
  status:      EquipmentStatus;
  changedAt:   string;
}

/** Copy with a new status: signals need a new reference to notify the map and counters. */
function withStatus(e: Equipment, status: EquipmentStatus): Equipment {
  return new Equipment({
    uuid: e.uuid, zoneId: e.zoneId, name: e.name, brand: e.brand, model: e.model,
    purchaseAmount: e.purchaseAmount, purchaseCurrency: e.purchaseCurrency,
    status, maintenanceThreshold: e.maintenanceThreshold,
  });
}

@Injectable({ providedIn: 'root' })
export class EquipmentStore {

  private readonly activeGymStore = inject(ActiveGymStore);
  private readonly adminGymStore  = inject(AdminGymStore);
  private readonly stomp          = inject(StompClient);
  private readonly destroyRef     = inject(DestroyRef);
  // Resolved lazily: AuthStore reaches this store through other stores during its own construction.
  private readonly injector       = inject(Injector);

  private readonly equipmentSignal = signal<Equipment[]>([]);
  readonly equipment = this.equipmentSignal.asReadonly();

  private readonly loadingSignal = signal(false);
  readonly loading = this.loadingSignal.asReadonly();

  private readonly errorSignal = signal<string | null>(null);
  readonly error = this.errorSignal.asReadonly();

  readonly equipmentCount     = computed(() => this.equipment().length);
  readonly availableCount     = computed(() => this.equipment().filter(e => e.status === EquipmentStatus.AVAILABLE).length);
  readonly occupiedCount      = computed(() => this.equipment().filter(e => e.status === EquipmentStatus.OCCUPIED).length);
  readonly activeCount        = computed(() => this.equipment().filter(e => e.status === EquipmentStatus.ACTIVE).length);
  readonly maintenanceCount   = computed(() => this.equipment().filter(e => e.status === EquipmentStatus.MAINTENANCE).length);
  readonly outOfServiceCount  = computed(() => this.equipment().filter(e => e.status === EquipmentStatus.OUT_OF_SERVICE).length);
  readonly decommissionedCount = computed(() => this.equipment().filter(e => e.status === EquipmentStatus.DECOMMISSIONED).length);

  /** Equipment that's usable right now: available, occupied by a user, or otherwise active — not sidelined by maintenance/decommission. */
  readonly operationalCount = computed(() => this.equipment().filter(e =>
    e.status === EquipmentStatus.AVAILABLE ||
    e.status === EquipmentStatus.OCCUPIED ||
    e.status === EquipmentStatus.ACTIVE
  ).length);

  /** Safety net only: while the STOMP socket is down the list is re-read at this pace. */
  private static readonly FALLBACK_POLL_INTERVAL_MS = 30000;

  /**
   * Gyms whose live status feed we follow: the client's active gym, or every gym the admin
   * owns (the admin endpoint lists the equipment of all of them).
   */
  private readonly liveGymIds = computed(() => {
    const active = this.activeGymStore.activeGym()?.gymId;
    if (active) return [active];
    return this.adminGymStore.myGyms().map(g => g.gymId);
  }, { equal: (a, b) => a.length === b.length && a.every((id, i) => id === b[i]) });

  constructor(private api: EquipmentApi) {
    // A client sees only their active gym's equipment via the association-guarded
    // gym-scoped endpoint; an admin has no client-gym association, so activeGym() stays
    // null and they fall back to the admin "my equipment" endpoint. Reloading whenever
    // activeGym() changes makes the map/reservation views populate on login and gym switch.
    effect(() => {
      this.activeGymStore.activeGym();
      untracked(() => this.loadEquipment());
    });

    // Live status: one subscription per followed gym; a change patches only that machine.
    effect(onCleanup => {
      const subscriptions = this.liveGymIds().map(gymId =>
        this.stomp.watch<EquipmentStatusMessage>(`/topic/gyms/${gymId}/equipment`)
          .subscribe(message => this.applyStatusChange(message)));
      onCleanup(() => subscriptions.forEach(s => s.unsubscribe()));
    });

    // Messages sent while the socket was down are lost: re-read the list on every (re)connect.
    effect(() => {
      if (this.stomp.connected()) untracked(() => this.refreshEquipment());
    });

    setInterval(() => {
      if (!this.stomp.connected()) this.refreshEquipment();
    }, EquipmentStore.FALLBACK_POLL_INTERVAL_MS);
  }

  private applyStatusChange({ equipmentId, status }: EquipmentStatusMessage): void {
    const current = this.equipmentSignal().find(e => e.uuid === equipmentId);
    if (!current) {
      // Equipment we haven't loaded yet (e.g. just registered): re-read the list.
      this.refreshEquipment();
      return;
    }
    if (current.status === status) return;
    this.equipmentSignal.update(list => list.map(e => e.uuid === equipmentId ? withStatus(e, status) : e));
  }

  /** Client → gym-scoped endpoint (their active gym); admin → the admin-owned equipment endpoint. */
  private equipmentSource(): Observable<Equipment[]> {
    const gymId = this.activeGymStore.activeGym()?.gymId;
    if (gymId) return this.api.getEquipmentByGym(gymId);
    // Only administrators may read the admin endpoint; a client without an active gym or a
    // technician would just get 403 on every page.
    return this.injector.get(AuthStore).isAdmin() ? this.api.getEquipment() : of([]);
  }

  addEquipment(entity: Equipment): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    this.api.registerEquipment(entity).pipe(retry(2)).subscribe({
      next: created => {
        const registered = (created && created.uuid) ? created : entity;
        this.equipmentSignal.update(list => [...list, registered]);
        this.loadingSignal.set(false);
      },
      error: err => {
        this.equipmentSignal.update(list => [...list, entity]);
        this.errorSignal.set(this.formatError(err, 'Failed to register equipment'));
        this.loadingSignal.set(false);
      },
    });
  }

  updateEquipmentStatus(uuid: string, status: EquipmentStatus): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    this.api.updateEquipmentStatus(uuid, status).pipe(retry(2)).subscribe({
      next: updated => {
        this.equipmentSignal.update(list => list.map(e => e.uuid === updated.uuid ? updated : e));
        this.loadingSignal.set(false);
      },
      error: err => {
        this.equipmentSignal.update(list => list.map(e => e.uuid === uuid ? Object.assign(Object.create(Object.getPrototypeOf(e)), e, { _status: status } as any) : e));
        this.errorSignal.set(this.formatError(err, 'Failed to update equipment status'));
        this.loadingSignal.set(false);
      },
    });
  }

  updateEquipmentDetails(uuid: string, details: EquipmentDetails): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    this.api.updateEquipmentDetails(uuid, details).subscribe({
      next: updated => {
        this.equipmentSignal.update(list => list.map(e => e.uuid === updated.uuid ? updated : e));
        this.loadingSignal.set(false);
      },
      error: err => {
        this.errorSignal.set(this.formatError(err, 'Failed to update equipment details'));
        this.loadingSignal.set(false);
      },
    });
  }

  defineMaintenanceThreshold(uuid: string, threshold: string): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    this.api.defineMaintenanceThreshold(uuid, threshold).pipe(retry(2)).subscribe({
      next: updated => {
        this.equipmentSignal.update(list => list.map(e => e.uuid === updated.uuid ? updated : e));
        this.loadingSignal.set(false);
      },
      error: err => {
        this.errorSignal.set(this.formatError(err, 'Failed to define maintenance threshold'));
        this.loadingSignal.set(false);
      },
    });
  }

  decommissionEquipment(uuid: string): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    this.api.decommissionEquipment(uuid).pipe(retry(2)).subscribe({
      next: () => {
        this.equipmentSignal.update(list => list.filter(e => e.uuid !== uuid));
        this.loadingSignal.set(false);
      },
      error: err => {
        this.errorSignal.set(this.formatError(err, 'Failed to decommission equipment'));
        this.loadingSignal.set(false);
      },
    });
  }

  private loadEquipment(): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    this.equipmentSource().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.equipmentSignal.set(list);
        this.loadingSignal.set(false);
      },
      error: () => {
        this.loadingSignal.set(false);
      },
    });
  }

  /** Silent background refresh — no loading/error signal churn, so status cards update without flicker. */
  refreshEquipment(): void {
    this.equipmentSource().subscribe({
      next: list => this.equipmentSignal.set(list),
      error: () => {},
    });
  }

  private formatError(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message || fallback;
    return fallback;
  }
}
