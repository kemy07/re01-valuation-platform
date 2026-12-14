export type UserRole = 'director' | 'reviewer' | 'inspector' | 'agency';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  license_no?: string | null;
  permissions?: string[];
}

export interface ZoneRow {
  id: string;
  city: string;
  name: string;
  code: string;
  center_lng: number;
  center_lat: number;
  residential_avg: number | null;
  commercial_avg: number | null;
  admin_avg: number | null;
  industrial_avg: number | null;
  hotel_avg: number | null;
  land_avg: number | null;
  confidence: number;
  case_count: number;
  status: string;
  last_updated: string;
  settings_version: number;
}

export interface BuildingProps {
  id: string;
  zone_id: string;
  zone_name: string;
  city: string;
  title: string;
  usage: string;
  floors: number;
  height: number;
  price_per_m2: number;
  confidence: number;
  year_built: number;
  typical_area_m2: number;
  lng: number;
  lat: number;
}

export interface GeoFeatureCollection {
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    id?: string | number;
    properties: Record<string, unknown>;
    geometry: {
      type: 'Polygon' | 'LineString' | 'Point';
      coordinates: unknown;
    };
  }>;
}

export interface Geo3dBundle {
  cities: Record<string, { center: [number, number]; zoom: number; pitch: number; bearing: number }>;
  zones: GeoFeatureCollection;
  parks: GeoFeatureCollection;
  roads: GeoFeatureCollection;
  buildings: GeoFeatureCollection;
}

export interface PropertyItem {
  id: string;
  zone_id: string;
  city: string;
  district: string;
  title: string;
  usage: 'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي';
  property_type: string;
  area_m2: number;
  floor: number;
  rooms: number;
  finishing: string;
  view_type: string;
  year_built: number;
  utilities: string;
  structural_state: string;
  price_total: number;
  price_per_m2: number;
  monthly_rent: number | null;
  is_installment: number;
  source_type: string;
  source_label: string;
  recorded_date: string;
  is_excluded: number;
  exclude_reason: string | null;
}

export interface SettingItem {
  key: string;
  label: string;
  value: number | number[];
  unit: string;
  category: string;
  visible_to_agencies: boolean;
  description: string;
}

export interface WorkflowItem {
  id: string;
  zone_id: string;
  zone_name: string;
  proposed_by: string;
  proposed_by_name: string;
  field_name: string;
  field_label: string;
  old_value: number;
  new_value: number;
  change_pct: number;
  requires_alert: number;
  reason: string;
  status: 'draft' | 'reviewed' | 'approved' | 'published' | 'rejected';
  reviewed_by_name: string | null;
  approved_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditEntry {
  id: number;
  timestamp: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  reason: string;
  before_json: string | null;
  after_json: string | null;
  settings_version: number | null;
  prev_hash: string;
  entry_hash: string;
}

export interface WsEventMessage {
  type: string;
  timestamp: string;
  payload: Record<string, unknown>;
}
