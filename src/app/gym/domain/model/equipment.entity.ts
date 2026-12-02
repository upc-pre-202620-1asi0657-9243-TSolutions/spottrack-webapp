export enum EquipmentStatus {
  AVAILABLE = 'AVAILABLE',
  OUT_OF_SERVICE = 'OUT_OF_SERVICE',
  MAINTENANCE = 'MAINTENANCE',
  ACTIVE = 'ACTIVE',
  OCCUPIED = 'OCCUPIED',
  DECOMMISSIONED = 'DECOMMISSIONED',
  // Held by a client's express reservation until check-in (set by the backend only).
  RESERVED = 'RESERVED',
}

export enum MuscleGroup {
  CARDIO    = 'CARDIO',
  CHEST     = 'CHEST',
  BACK      = 'BACK',
  LEGS      = 'LEGS',
  SHOULDERS = 'SHOULDERS',
  ARMS      = 'ARMS',
  CORE      = 'CORE',
  FULL_BODY = 'FULL_BODY',
}

export const MUSCLE_GROUPS = Object.values(MuscleGroup);

export class Equipment {
  private _uuid: string;
  private _zoneId: string;
  private _name: string;
  private _brand: string;
  private _model: string;
  private _purchaseAmount: number;
  private _purchaseCurrency: string;
  private _status: EquipmentStatus;
  private _muscleGroup: MuscleGroup;
  private _maintenanceThreshold: string | null;

  constructor(props: {
    uuid: string;
    zoneId: string;
    name: string;
    brand: string;
    model: string;
    purchaseAmount: number;
    purchaseCurrency: string;
    status: EquipmentStatus;
    muscleGroup?: MuscleGroup;
    maintenanceThreshold?: string | null;
  }) {
    this._uuid = props.uuid;
    this._zoneId = props.zoneId;
    this._name = props.name;
    this._brand = props.brand;
    this._model = props.model;
    this._purchaseAmount = props.purchaseAmount;
    this._purchaseCurrency = props.purchaseCurrency;
    this._status = props.status;
    this._muscleGroup = props.muscleGroup ?? MuscleGroup.FULL_BODY;
    this._maintenanceThreshold = props.maintenanceThreshold ?? null;
  }

  get uuid(): string {
    return this._uuid;
  }
  get zoneId(): string {
    return this._zoneId;
  }
  set zoneId(v: string) {
    this._zoneId = v;
  }
  get name(): string {
    return this._name;
  }
  set name(v: string) {
    this._name = v;
  }
  get brand(): string {
    return this._brand;
  }
  set brand(v: string) {
    this._brand = v;
  }
  get model(): string {
    return this._model;
  }
  set model(v: string) {
    this._model = v;
  }
  get purchaseAmount(): number {
    return this._purchaseAmount;
  }
  set purchaseAmount(v: number) {
    this._purchaseAmount = v;
  }
  get purchaseCurrency(): string {
    return this._purchaseCurrency;
  }
  set purchaseCurrency(v: string) {
    this._purchaseCurrency = v;
  }
  get status(): EquipmentStatus {
    return this._status;
  }
  set status(v: EquipmentStatus) {
    this._status = v;
  }
  get muscleGroup(): MuscleGroup {
    return this._muscleGroup;
  }
  set muscleGroup(v: MuscleGroup) {
    this._muscleGroup = v;
  }
  get maintenanceThreshold(): string | null {
    return this._maintenanceThreshold;
  }
  set maintenanceThreshold(v: string | null) {
    this._maintenanceThreshold = v;
  }
}
