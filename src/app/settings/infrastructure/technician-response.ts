export interface TechnicianResource {
  id:   string;
  name: string;
}

export type TechnicianResponse = TechnicianResource[];

export interface RegisterTechnicianRequest {
  email:     string;
  password:  string;
  firstName: string;
  lastName:  string;
}

export interface TechnicianAccountResource {
  id:           number;
  email:        string;
  roles:        string[];
  technicianId: string;
}
