export enum BlockStatus {
  SCHEDULED = 'SCHEDULED',
  ACTIVE    = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  EXPIRED   = 'EXPIRED',
}

/** Wall-clock times in the gym's time zone (e.g. America/Lima), as the backend sends and expects them. */
export interface BlockInterval {
  start: string;
  end:   string;
}

export interface MaintenanceBlock extends BlockInterval {
  id:                  string;
  equipmentId:         string;
  timeZone:            string;
  reason:              string;
  status:              BlockStatus;
  causedUnavailability: boolean;
}

export interface PeakSlot {
  dayOfWeek: string;
  hour:      number;
}

export type DemandSource = 'HISTORY' | 'FALLBACK';

/** The backend refused the interval because it touches peak hours; it proposes valley intervals instead. */
export interface PeakHoursRejection {
  warning:      string;
  demandSource: DemandSource;
  timeZone:     string;
  peakSlots:    PeakSlot[];
  alternatives: BlockInterval[];
}

export const OPEN_BLOCK_STATUSES: readonly BlockStatus[] = [BlockStatus.SCHEDULED, BlockStatus.ACTIVE];
