export enum MovementType {
  USAGE      = 'USAGE',
  RESTOCK    = 'RESTOCK',
  ADJUSTMENT = 'ADJUSTMENT',
}

export interface SparePart {
  id:             string;
  branchId:       string;
  name:           string;
  quantityOnHand: number;
  minimumLevel:   number;
  /** True while the stock is at or below the minimum, whether or not the restock alert was shown. */
  lowStock:       boolean;
}

export interface SparePartMovement {
  id:                string;
  sparePartId:       string;
  type:              MovementType;
  /** Units moved; negative when stock left (usage or a negative adjustment). */
  quantity:          number;
  quantityAfter:     number;
  ticketId:          string | null;
  performedByUserId: number | null;
  reason:            string | null;
  occurredAt:        string;
}

export const SPARE_PART_NAME_MAX = 80;
