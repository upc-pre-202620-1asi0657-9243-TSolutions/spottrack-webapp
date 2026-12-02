import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MatTableModule } from '@angular/material/table';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { FormsModule } from '@angular/forms';
import { MonitoringStore } from '../../../monitoring/application/monitoring.store';
import { SessionTrackerResource } from '../../../monitoring/infrastructure/monitoring-response';
import { PaginatorComponent, paginate } from '../../../shared/presentation/components/paginator/paginator';

interface SensorRow {
  sensorId: string;
  equipmentId: string;
  equipmentName: string | null;
  equipmentStatus: string | null;
  registeredAt: string;
  online: boolean;
  lastSeenAt: string | null;
}

@Component({
  selector: 'app-iot-monitoring',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    TranslateModule,
    MatTableModule,
    MatIconModule,
    MatProgressSpinnerModule,
    PaginatorComponent,
  ],
  templateUrl: './iot-monitoring.html',
  styleUrl: './iot-monitoring.scss',
})
export class IotMonitoringComponent {
  readonly sessionStore = inject(MonitoringStore);

  /** Sensor connectivity changes on its own (heartbeat timeout), so keep the table live. */
  private static readonly AUTO_REFRESH_MS = 10000;

  constructor() {
    this.refreshAll();
    const timer = setInterval(() => {
      this.sessionStore.refreshMotionSensors();
      this.sessionStore.loadNetworkHealth();
    }, IotMonitoringComponent.AUTO_REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));

    // A new search starts on the first page.
    effect(() => {
      this.searchQuery();
      this.sensorPage.set(0);
    }, { allowSignalWrites: true });
  }

  readonly displayedColumns = ['sensorId', 'equipment', 'status', 'connectivity', 'registeredAt', 'actions'];

  readonly isLoading = this.sessionStore.actionLoading;

  readonly sensorRows = computed<SensorRow[]>(() =>
    this.sessionStore.motionSensors().map(s => ({
      sensorId: s.motionSensorId,
      equipmentId: s.equipmentId,
      equipmentName: s.equipmentName,
      equipmentStatus: s.equipmentStatus,
      registeredAt: s.registeredAt,
      online: s.online,
      lastSeenAt: s.lastSeenAt,
    }))
  );

  readonly motionSensorCount = computed(() => this.sessionStore.motionSensors().length);
  readonly onlineSensorCount = computed(() =>
    this.sessionStore.motionSensors().filter(s => s.online).length
  );
  readonly connectedSensorsCardClass = computed(() => {
    const total = this.motionSensorCount();
    const online = this.onlineSensorCount();
    if (total === 0 || online === total) return 'stat-card--online';
    return online > 0 ? 'stat-card--battery' : 'stat-card--offline';
  });

  /**
   * The admin doesn't need to know about MQTT brokers: only warn when the backend
   * can't reach any of them, since then no sensor data is arriving at all.
   */
  readonly sensorNetworkDown = computed(() => this.sessionStore.networkHealth()?.status === 'DOWN');

  readonly activeSessionCount = computed(() =>
    this.sessionStore.trackedSessions().filter(s => s.sessionIsActive).length
  );

  searchQuery = signal('');

  readonly filteredSensors = computed(() => {
    const q = this.searchQuery().toLowerCase();
    return this.sensorRows().filter(s =>
      !q ||
      s.sensorId.toLowerCase().includes(q) ||
      (s.equipmentName ?? '').toLowerCase().includes(q)
    );
  });

  readonly sensorPage     = signal(0);
  readonly sensorPageSize = signal(10);

  readonly pagedSensors = computed(() =>
    paginate(this.filteredSensors(), this.sensorPage(), this.sensorPageSize())
  );

  onSearchChange(v: string): void { this.searchQuery.set(v); }

  onRefresh(): void { this.refreshAll(); }

  /**
   * Simulates a real sensor detecting movement on its equipment — the same
   * capture-motion call a physical motion sensor would make. Works for
   * any registered sensor regardless of whether a session tracker already
   * exists for its equipment: the backend either updates the existing one or
   * auto-creates a walk-up tracker on the first detection.
   */
  simulateMotion(row: SensorRow): void {
    this.sessionStore.captureMotionSensorReading(row.equipmentId, true);
  }

  private refreshAll(): void {
    this.sessionStore.loadMotionSensors();
    this.sessionStore.loadSessionTrackers();
    this.sessionStore.loadNetworkHealth();
  }

  // ── Session monitoring (usage detection, inactivity, session time) ─────────

  readonly sessionLoading = this.sessionStore.actionLoading;
  readonly sessionError = this.sessionStore.actionError;
  readonly trackedSessions = this.sessionStore.trackedSessions;
  readonly lastCalculatedTime = this.sessionStore.lastCalculatedTime;

  readonly sessionPage     = signal(0);
  readonly sessionPageSize = signal(5);

  readonly pagedSessions = computed(() =>
    paginate(this.trackedSessions(), this.sessionPage(), this.sessionPageSize())
  );

  readonly selectedSessionId = signal<string | null>(null);
  readonly selectedSession = computed<SessionTrackerResource | undefined>(() =>
    this.trackedSessions().find(s => s.sessionTrackerId === this.selectedSessionId())
  );

  selectSession(sessionTrackerId: string): void {
    this.selectedSessionId.set(sessionTrackerId);
    this.sessionStore.clearLastCalculatedTime();
  }

  verifySession(): void {
    const id = this.selectedSessionId();
    if (id) this.sessionStore.verifySessionUsage(id);
  }

  endSession(): void {
    const id = this.selectedSessionId();
    if (id) this.sessionStore.endUsageSession(id);
  }

  calculateSessionTime(): void {
    const id = this.selectedSessionId();
    if (id) this.sessionStore.calculateSessionTime(id);
  }

  captureMotionReading(detected: boolean): void {
    const equipmentId = this.selectedSession()?.equipmentId;
    if (equipmentId) this.sessionStore.captureMotionSensorReading(equipmentId, detected);
  }
}
