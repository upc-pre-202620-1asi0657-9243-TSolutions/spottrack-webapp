export interface RegisterMotionSensorRequest {
  equipmentId: string;
}

export interface ReportAnomalyRequest {
  reservationId: string;
  equipmentId: string;
  zoneId: string;
  anomalyDescription: string;
}
