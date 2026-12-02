import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { switchMap } from 'rxjs';
import { AuthStore } from '../../auth/application/auth.store';
import { EquipmentStore } from '../../gym/application/equipment.store';
import { EquipmentStatus, MuscleGroup } from '../../gym/domain/model/equipment.entity';
import { AlertsService } from '../../alerts/application/alerts.service';
import { ReservationApi } from '../infrastructure/reservation-api';
import { AlternativeEquipmentResource, ReservationResource } from '../infrastructure/reservation-response';

/** A reservation that ran out while the client was on the page, kept until they dismiss it. */
export interface ExpiredReservation {
  reservationId: string;
  equipmentId:   string;
  equipmentName: string;
}

interface TrackedReservation {
  reservationId:   string;
  machineId:       string;
  equipmentId:     string;
  durationSeconds: number;
  timerStarted:    boolean;
  activatedAtMs:   number | null;
}

export interface CheckInResult {
  ok: boolean;
  /** No pending reservation of the caller matches the scanned machine. */
  noReservation?: boolean;
  /** Localized reason from the backend when it refused the check-in. */
  message?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ReservationStore {

  private readonly api            = inject(ReservationApi);
  private readonly auth           = inject(AuthStore);
  private readonly equipmentStore = inject(EquipmentStore);
  private readonly alertsService  = inject(AlertsService);

  private readonly tracked             = signal<Map<string, TrackedReservation>>(new Map());
  private readonly historySignal       = signal<ReservationResource[]>([]);
  private readonly histLoadingSignal   = signal(false);
  private readonly errorSignal         = signal<string | null>(null);
  private readonly creatingSignal      = signal(false);
  private readonly nowMs               = signal(Date.now());
  private readonly expiredSignal       = signal<ExpiredReservation[]>([]);
  private readonly alternativesSignal  = signal<AlternativeEquipmentResource[]>([]);
  private readonly altLoadingSignal    = signal(false);
  private readonly altErrorSignal      = signal<string | null>(null);
  private readonly requestIdByEquip    = new Map<string, string>();

  private readonly endedIds = new Set<string>();

  readonly activeReservations   = computed(() => this.historySignal().filter(r => r.status === 'ACTIVE'));
  readonly availableEquipment   = computed(() =>
    this.equipmentStore.equipment().filter(e => e.status === EquipmentStatus.AVAILABLE)
  );
  readonly expiredReservations  = this.expiredSignal.asReadonly();
  readonly history              = this.historySignal.asReadonly();
  readonly historyLoading       = this.histLoadingSignal.asReadonly();
  readonly reservationError     = this.errorSignal.asReadonly();
  readonly creating             = this.creatingSignal.asReadonly();
  readonly alternatives         = this.alternativesSignal.asReadonly();
  readonly alternativesLoading  = this.altLoadingSignal.asReadonly();
  readonly alternativesError    = this.altErrorSignal.asReadonly();
  readonly hasActiveReservation = computed(() => this.activeReservations().length > 0);

  private readonly justExpired = computed(() =>
    this.activeReservations().filter(r =>
      r.timerExpiry != null && this.timeRemainingSeconds(r.id, r.timerExpiry) === 0
    )
  );

  constructor() {
    setInterval(() => this.nowMs.set(Date.now()), 1000);

    effect(() => {
      const expired = this.justExpired();
      untracked(() => {
        expired.forEach(r => {
          if (!this.endedIds.has(r.id)) {
            this.endedIds.add(r.id);
            const equipmentName = this.getEquipmentName(r.equipmentId);
            this.expiredSignal.update(list => [...list, { reservationId: r.id, equipmentId: r.equipmentId, equipmentName }]);
            this.endReservation(r.id);
            this.alertsService.addReservationExpiredAlert(equipmentName);
          }
        });
      });
    });
  }

  timeRemainingSeconds(reservationId: string | null, timerExpiry: string | null | undefined): number {
    if (reservationId) {
      const entry = [...this.tracked().values()].find(v => v.reservationId === reservationId);
      if (entry?.activatedAtMs) {
        const remaining = entry.activatedAtMs + entry.durationSeconds * 1000 - this.nowMs();
        return Math.max(0, Math.floor(remaining / 1000));
      }
    }
    if (!timerExpiry) return 0;
    return Math.max(0, Math.floor((new Date(timerExpiry).getTime() - this.nowMs()) / 1000));
  }

  loadHistory(): void {
    this.histLoadingSignal.set(true);
    this.api.getAllReservations().subscribe({
      next: all => {
        this.historySignal.set(all);
        this.histLoadingSignal.set(false);
      },
      error: () => this.histLoadingSignal.set(false),
    });
  }

  createReservation(machineId: string, durationSeconds: number): void {
    this.creatingSignal.set(true);
    this.errorSignal.set(null);

    const clientId   = this.auth.currentUser()?.id ?? 0;
    const now        = new Date();
    const endDate    = new Date(now.getTime() + durationSeconds * 1000);
    const activation = new Date(now.getTime() + 5 * 60 * 1000);

    const pad          = (n: number) => String(n).padStart(2, '0');
    const toTimeString = (d: Date)   =>
      `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    this.api.initiateExpressReservation({
      clientId,
      equipmentId: machineId,
      startTime:   toTimeString(now),
      endTime:     toTimeString(endDate),
      startedAt:   now.toISOString().split('.')[0],
      timeExpiry:  activation.toISOString().split('.')[0],
    }).subscribe({
      next: res => {
        this.tracked.update(map => {
          const next = new Map(map);
          next.set(machineId, {
            reservationId:   res.id,
            machineId,
            equipmentId:     machineId,
            durationSeconds,
            timerStarted:    false,
            activatedAtMs:   null,
          });
          return next;
        });
        this.creatingSignal.set(false);
        this.loadHistory();
        this.equipmentStore.refreshEquipment();
      },
      error: (err) => {
        const errBody   = err?.error ?? {};
        const serverMsg = ((errBody.details ?? errBody.message ?? '') as string).toLowerCase();
        let errorKey = 'reservation.error.generic';
        if (serverMsg.includes('equipment already has') || serverMsg.includes('equipment is already reserved')) {
          errorKey = 'reservation.error.equipmentAlreadyReserved';
        } else if (serverMsg.includes('client already has') || serverMsg.includes('you already have')) {
          errorKey = 'reservation.error.alreadyActive';
        } else if (serverMsg.includes('not available')) {
          errorKey = 'reservation.error.equipmentNotAvailable';
        } else if (serverMsg.includes('active reservation')) {
          errorKey = 'reservation.error.alreadyActive';
        }
        this.errorSignal.set(errorKey);
        this.creatingSignal.set(false);
        this.equipmentStore.refreshEquipment();
      },
    });
  }

  clearError(): void { this.errorSignal.set(null); }

  activateReservation(reservationId: string, startTime: string, endTime: string,
                      onResult?: (result: CheckInResult) => void): void {
    const entry       = [...this.tracked().values()].find(v => v.reservationId === reservationId);
    const storedSecs  = entry?.durationSeconds ?? null;
    const durationMinutes = storedSecs != null
      ? Math.max(1, Math.round(storedSecs / 60))
      : this.parseDurationMinutes(startTime, endTime);

    const activatedAtMs = Date.now();

    this.api.startTimer(reservationId, durationMinutes).subscribe({
      next: () => {
        if (entry) {
          this.tracked.update(map => {
            const next = new Map(map);
            const cur  = next.get(entry.machineId);
            if (cur) next.set(entry.machineId, {
              ...cur,
              timerStarted:    true,
              activatedAtMs,
              durationSeconds: storedSecs ?? cur.durationSeconds,
            });
            return next;
          });
        }
        this.loadHistory();
        this.equipmentStore.refreshEquipment();
        onResult?.({ ok: true });
      },
      // The backend's message is already localized (e.g. the hold expired).
      error: err => onResult?.({ ok: false, message: err?.error?.message ?? null }),
    });
  }

  cancelReservation(reservationId: string): void {
    const entry = [...this.tracked().values()].find(v => v.reservationId === reservationId);
    if (entry) this.removeTracked(entry.machineId);

    this.api.cancelReservation(reservationId).subscribe({
      next:  () => { this.loadHistory(); this.equipmentStore.refreshEquipment(); },
      error: () => { this.loadHistory(); this.equipmentStore.refreshEquipment(); },
    });
  }

  endReservation(reservationId: string): void {
    const entry = [...this.tracked().values()].find(v => v.reservationId === reservationId);
    if (entry) this.removeTracked(entry.machineId);

    this.api.endReservation(reservationId).subscribe({
      next:  () => { this.loadHistory(); this.equipmentStore.refreshEquipment(); },
      error: () => { this.loadHistory(); this.equipmentStore.refreshEquipment(); },
    });
  }

  /** Reports the check-in only once the backend has started the timer (or refused to). */
  scanAndActivate(scannedEquipmentId: string, onResult: (result: CheckInResult) => void): void {
    const equipmentId = scannedEquipmentId.trim().toLowerCase();
    const reservation = this.activeReservations()
      .find(r => r.equipmentId.toLowerCase() === equipmentId && !r.timerExpiry);
    if (!reservation) {
      onResult({ ok: false, noReservation: true });
      return;
    }
    this.activateReservation(reservation.id, reservation.startTime, reservation.endTime, onResult);
  }

  dismissExpired(reservationId: string): void {
    this.expiredSignal.update(list => list.filter(r => r.reservationId !== reservationId));
  }

  formatTimer(seconds: number): string {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  getEquipmentName(equipmentId: string): string {
    const byUuid = this.equipmentStore.equipment().find(e => e.uuid === equipmentId);
    if (byUuid) return byUuid.name;
    return equipmentId.length > 12 ? equipmentId.slice(0, 8) + '…' : equipmentId;
  }

  private parseDurationMinutes(startTime: string, endTime: string): number {
    const toSecs = (t: string) => {
      const [h, m, s = 0] = t.split(':').map(Number);
      return h * 3600 + m * 60 + s;
    };
    let diff = toSecs(endTime) - toSecs(startTime);
    if (diff <= 0) diff += 24 * 3600;
    return Math.max(1, Math.ceil(diff / 60));
  }

  loadAlternatives(equipmentId: string, muscleGroup?: MuscleGroup | null): void {
    const clientId = this.auth.currentUser()?.id ?? 0;
    if (!clientId) return;

    this.altLoadingSignal.set(true);
    this.altErrorSignal.set(null);

    const existingRequestId = this.requestIdByEquip.get(equipmentId);
    const requestId$ = existingRequestId
      ? this.api.getAlternatives(existingRequestId, muscleGroup)
      : this.api.submitRequest(clientId, equipmentId).pipe(
          switchMap(req => {
            this.requestIdByEquip.set(equipmentId, req.id);
            return this.api.getAlternatives(req.id, muscleGroup);
          })
        );

    requestId$.subscribe({
      next: list => {
        this.alternativesSignal.set(list);
        this.altLoadingSignal.set(false);
      },
      error: () => {
        this.requestIdByEquip.delete(equipmentId);
        this.alternativesSignal.set([]);
        this.altErrorSignal.set('map.alternatives.loadError');
        this.altLoadingSignal.set(false);
      },
    });
  }

  clearAlternatives(): void {
    this.alternativesSignal.set([]);
    this.altErrorSignal.set(null);
    this.altLoadingSignal.set(false);
  }

  private removeTracked(machineId: string): void {
    this.tracked.update(map => {
      const next = new Map(map);
      next.delete(machineId);
      return next;
    });
  }
}
