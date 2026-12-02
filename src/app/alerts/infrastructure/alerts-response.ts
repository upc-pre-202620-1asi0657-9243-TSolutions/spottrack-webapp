export interface AlertResource {
  id:          number;
  equipmentId: string;
  severity:    'WARNING' | 'CRITICAL';
  message:     string;
  isResolved:  boolean;
  createdAt:   string;
  /** Event that raised the alert; null for alerts created before the source was tracked. */
  source?:     'MAINTENANCE' | 'SENSOR' | 'ANOMALY' | 'INVENTORY' | null;
  /** Whether the admin has read it; absent on backends that do not store read state. */
  read?:       boolean;
  readAt?:     string | null;
}

export type AlertResponse = AlertResource[];
