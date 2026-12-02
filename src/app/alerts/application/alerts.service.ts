import { Injectable, signal, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { AlertsApi } from '../infrastructure/alerts-api';
import { AlertResource } from '../infrastructure/alerts-response';
import { ClientNotificationsApi } from '../../notifications/infrastructure/client-notifications-api';

export type BackendAlertKind = 'MAINTENANCE' | 'SENSOR' | 'ANOMALY' | 'INVENTORY';

const SENSOR_DISCONNECTED = 'IoT motion sensor disconnected from the network.';
const THRESHOLD_REACHED   = 'Equipment maintenance threshold reached: preventive maintenance required.';

/** What raised the alert; alerts created before the backend tracked the source are told apart by their text. */
export function alertKindOf(r: Pick<AlertResource, 'source' | 'severity' | 'message'>): BackendAlertKind {
  if (r.source) return r.source;
  if (r.message === SENSOR_DISCONNECTED) return 'SENSOR';
  if (/^Low stock of /.test(r.message)) return 'INVENTORY';
  if (/^Anomaly reported: /.test(r.message)) return 'ANOMALY';
  return r.severity === 'WARNING' ? 'MAINTENANCE' : 'ANOMALY';
}

const ALERT_VIEWS: Record<Exclude<BackendAlertKind, 'INVENTORY'>, { titleKey: string; icon: string; route: string; withEquipment: boolean }> = {
  MAINTENANCE: { titleKey: 'alerts.backend.maintenanceThreshold.title', icon: 'build',          route: '/maintenance', withEquipment: true },
  SENSOR:      { titleKey: 'alerts.backend.sensorDisconnected.title',   icon: 'sensors_off',    route: '/iot',         withEquipment: false },
  ANOMALY:     { titleKey: 'alerts.backend.anomalyReported.title',      icon: 'report_problem', route: '/maintenance', withEquipment: true },
};

/**
 * The backend stores alert texts in English; the known ones are shown through i18n keys so they
 * follow the interface language. Unknown texts are shown as they are.
 */
export function describeAlertMessage(message: string): { key: string; params?: Record<string, string> } | null {
  if (message === SENSOR_DISCONNECTED) return { key: 'alerts.backend.sensorDisconnected.message' };
  if (message === THRESHOLD_REACHED)   return { key: 'alerts.backend.maintenanceThreshold.message' };
  const anomaly = /^Anomaly reported: ([\s\S]*)$/.exec(message);
  if (anomaly) return { key: 'alerts.backend.anomalyReported.message', params: { description: anomaly[1] } };
  const stock = /^Low stock of "(.+)" at "(.+)": (\d+) unit\(s\) left, minimum level (\d+)\.$/.exec(message);
  if (stock) return { key: 'alerts.backend.lowStock.message', params: { part: stock[1], branch: stock[2], units: stock[3], minimum: stock[4] } };
  return null;
}

export interface AppAlert {
  id: string;
  backendId?: number;       // present only for alerts sourced from the backend
  clientNotificationId?: number; // present only for client notifications sourced from the backend
  equipmentId?: string;
  severity?: 'WARNING' | 'CRITICAL'; // present only for alerts sourced from the backend
  title?: string;           // plain text (for dynamically generated alerts)
  titleKey?: string;        // i18n key (for seeded/static alerts)
  titleParams?: Record<string, string>; // interpolation values for titleKey
  description?: string;
  descriptionKey?: string;
  descriptionParams?: Record<string, string>; // interpolation values for descriptionKey
  type: 'admin' | 'client' | 'system';
  icon: string;
  date: Date;
  targetRoute: string;
  targetQuery?: Record<string, string>; // narrows the target page, e.g. to the equipment's ticket
  read: boolean;
}

@Injectable({ providedIn: 'root' })
export class AlertsService {
  private translate = inject(TranslateService);
  private api        = inject(AlertsApi);
  private notificationsApi = inject(ClientNotificationsApi);

  alerts = signal<AppAlert[]>([]);

  constructor() {
    this.loadBackendAlerts();
  }

  private loadBackendAlerts(): void {
    this.api.getAlerts().subscribe({
      next: resources => {
        const mapped = resources.map(r => this.toAppAlert(r));
        this.alerts.update(list => [...mapped, ...list]);
      },
      error: () => { /* alert bell stays local-only if the backend call fails */ },
    });
  }

  private toAppAlert(r: AlertResource): AppAlert {
    const kind = alertKindOf(r);
    if (kind === 'INVENTORY') return this.toLowStockAlert(r);
    const view = ALERT_VIEWS[kind];
    const text = describeAlertMessage(r.message);
    return {
      id:                `BE-${r.id}`,
      backendId:         r.id,
      equipmentId:       r.equipmentId,
      severity:          r.severity,
      titleKey:          view.titleKey,
      description:       r.message,
      descriptionKey:    text?.key,
      descriptionParams: text?.params,
      type:              'admin',
      icon:              view.icon,
      date:              new Date(r.createdAt),
      targetRoute:       view.route,
      targetQuery:       view.withEquipment ? { equipment: r.equipmentId } : undefined,
      read:              r.read ?? r.isResolved,
    };
  }

  /** The backend writes `Low stock of "<part>" at "<branch>": N unit(s) left, minimum level M.` */
  private toLowStockAlert(r: AlertResource): AppAlert {
    const named = /^Low stock of "(.+)" at "(.+)":/.exec(r.message);
    const text = describeAlertMessage(r.message);
    return {
      id:                `BE-${r.id}`,
      backendId:         r.id,
      equipmentId:       r.equipmentId,
      severity:          r.severity,
      titleKey:          named ? 'alerts.backend.lowStock.title' : 'alerts.backend.lowStock.titleGeneric',
      titleParams:       named ? { part: named[1], branch: named[2] } : undefined,
      description:       r.message,
      descriptionKey:    text?.key,
      descriptionParams: text?.params,
      type:              'admin',
      icon:              'inventory_2',
      date:              new Date(r.createdAt),
      targetRoute:       '/maintenance/spare-parts',
      read:              r.read ?? r.isResolved,
    };
  }

  // Called when a reservation timer expires. `machineName` is the equipment's
  // real display name — not a `machines.names.*` translation key, since real
  // equipment names come straight from the database, already human-readable.
  addReservationExpiredAlert(machineName: string): void {
    this.alerts.update(list => [
      {
        id:          `RES-EXP-${Date.now()}`,
        title:       this.translate.instant('clientAlerts.reservationExpired.title',       { machine: machineName }),
        description: this.translate.instant('clientAlerts.reservationExpired.description', { machine: machineName }),
        type:        'client',
        icon:        'event_busy',
        date:        new Date(),
        targetRoute: '/bookings',
        read:        false,
      },
      ...list,
    ]);
  }

  /**
   * Adds client notifications coming from the backend (initial load or real-time push).
   * Notifications already in the inbox are kept as they are, so local read state isn't lost.
   */
  addClientNotifications(incoming: AppAlert[]): void {
    this.alerts.update(list => {
      const known = new Set(list.map(a => a.id));
      const fresh = incoming.filter(a => !known.has(a.id));
      return [...fresh, ...list].sort((a, b) => b.date.getTime() - a.date.getTime());
    });
  }

  deleteAlert(id: string): void {
    const alert = this.alerts().find(a => a.id === id);
    if (alert?.backendId) {
      this.api.resolveAlert(alert.backendId).subscribe();
    }
    if (alert) this.syncClientNotificationRead(alert);
    this.alerts.update(list => list.filter(a => a.id !== id));
  }

  /** Resolves every backend-sourced alert belonging to the given role, then clears them from the inbox. */
  clearAllForRole(role: 'admin' | 'client'): void {
    const toClear = this.alerts().filter(a => role === 'client' ? a.type === 'client' : a.type !== 'client');
    for (const alert of toClear) {
      if (alert.backendId) this.api.resolveAlert(alert.backendId).subscribe();
      this.syncClientNotificationRead(alert);
    }
    this.alerts.update(list => list.filter(a => !toClear.includes(a)));
  }

  /** Marks one alert read, e.g. when it is opened in the inbox reading pane. */
  markRead(id: string): void {
    const alert = this.alerts().find(a => a.id === id);
    if (!alert || alert.read) return;
    this.syncClientNotificationRead(alert);
    // Saved in the backend so it stays read after a reload (older backends answer 404: local only).
    if (alert.backendId) this.api.markRead(alert.backendId).subscribe({ error: () => {} });
    this.alerts.update(list => list.map(a => a.id === id ? { ...a, read: true } : a));
  }

  /** Flags an alert as unread again, e.g. to come back to it later. */
  markUnread(id: string): void {
    const alert = this.alerts().find(a => a.id === id);
    if (!alert || !alert.read) return;
    if (alert.backendId) this.api.markUnread(alert.backendId).subscribe({ error: () => {} });
    this.alerts.update(list => list.map(a => a.id === id ? { ...a, read: false } : a));
  }

  // Only marks alerts that belong to the given role as read
  markReadForRole(role: 'admin' | 'client'): void {
    if (role === 'client') {
      this.alerts().filter(a => a.type === 'client').forEach(a => this.syncClientNotificationRead(a));
    } else if (this.alerts().some(a => a.backendId && !a.read)) {
      this.api.markAllRead().subscribe({ error: () => {} });
    }
    this.alerts.update(list =>
      list.map(a => {
        if (role === 'client' && a.type !== 'client') return a;
        return { ...a, read: true };
      })
    );
  }

  /** A client notification read (or removed) in the inbox is marked read in the backend too. */
  private syncClientNotificationRead(alert: AppAlert): void {
    if (alert.clientNotificationId && !alert.read) {
      this.notificationsApi.markAsRead(alert.clientNotificationId).subscribe({ error: () => {} });
    }
  }

  /** Called by AuthStore on logout to prevent stale alert data from bleeding into the next session. */
  reset(): void {
    this.alerts.set([]);
  }
}
