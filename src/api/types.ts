export type Role = "admin" | "auditor" | "technician";

export interface User {
  id: number;
  username: string;
  role: Role;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
}

export interface Pallet {
  id: number;
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  status: "in_stock" | "unloaded";
  location: string;
  loaded_at: string;
  loaded_by: string | null;
  unloaded_at: string | null;
  unloaded_by: string | null;
}

export type CellStatus = "free" | "occupied" | "transfer";

export interface Cell {
  code: string;
  column: string;
  row: number;
  is_transfer_point: boolean;
  status: CellStatus;
  pallet: Pallet | null;
}

export interface Summary {
  storage_total: number;
  occupied: number;
  free: number;
  occupancy_percent: number;
  total_quantity: number;
}

export interface Shuttle {
  identifier: string;
  status: string;
  status_label: string;
  battery_percent: number;
  updated_at: string;
}

export interface WarehouseMap {
  generated_at: string;
  locations: Cell[];
  summary: Summary;
  shuttle: Shuttle | null;
}

export interface HistoryPoint {
  date: string;
  occupied: number;
  free: number;
  source: string;
}

export interface StockEvent {
  id: number;
  kind: "load" | "unload";
  pallet_number: string;
  item_name: string;
  quantity: number;
  location: string;
  performed_by: string | null;
  created_at: string;
}

export interface Dashboard {
  summary: Summary;
  history: HistoryPoint[];
  pallets: Pallet[];
  recent_events: StockEvent[];
  shuttle: Shuttle | null;
}

export interface LoadInput {
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  location: string;
}
