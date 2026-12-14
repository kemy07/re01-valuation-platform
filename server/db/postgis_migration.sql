-- ============================================================================
-- Ministry of Finance RE-01 National Production Database Migration Blueprint
-- Target Stack: PostgreSQL 16 + PostGIS 3.4 + TimescaleDB (27 Governorates)
-- Compliant with FRA Decree 191 of 2026 & Spatial Vector Tiles (PMTiles/Martin)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Homogeneous Zones with PostGIS Spatial Polygons (SRID 4326 WGS84)
CREATE TABLE IF NOT EXISTS zones (
  id TEXT PRIMARY KEY,
  governorate TEXT NOT NULL,
  city TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  centroid GEOMETRY(Point, 4326) NOT NULL,
  boundary GEOMETRY(MultiPolygon, 4326),
  residential_avg NUMERIC(12, 2),
  commercial_avg NUMERIC(12, 2),
  admin_avg NUMERIC(12, 2),
  industrial_avg NUMERIC(12, 2),
  hotel_avg NUMERIC(12, 2),
  land_avg NUMERIC(12, 2),
  confidence SMALLINT NOT NULL CHECK (confidence BETWEEN 0 AND 100),
  case_count INTEGER NOT NULL DEFAULT 0,
  iaao_cod_pct NUMERIC(5, 2),
  status TEXT NOT NULL DEFAULT 'published',
  settings_version INTEGER NOT NULL DEFAULT 4,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_zones_boundary_gist ON zones USING GIST (boundary);
CREATE INDEX IF NOT EXISTS idx_zones_centroid_gist ON zones USING GIST (centroid);
CREATE INDEX IF NOT EXISTS idx_zones_gov_city ON zones (governorate, city);

-- 2. Verified Real Estate Transactions, Field Inspections & Government Tenders
CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  zone_id TEXT NOT NULL REFERENCES zones(id),
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  title TEXT NOT NULL,
  usage TEXT NOT NULL CHECK (usage IN ('سكني','تجاري','إداري','صناعي','فندقي','أراضي')),
  property_type TEXT NOT NULL,
  area_m2 NUMERIC(10, 2) NOT NULL,
  floor SMALLINT NOT NULL DEFAULT 0,
  rooms SMALLINT NOT NULL DEFAULT 0,
  finishing TEXT NOT NULL,
  view_type TEXT NOT NULL,
  year_built SMALLINT NOT NULL,
  price_total NUMERIC(15, 2) NOT NULL,
  price_per_m2 NUMERIC(12, 2) NOT NULL,
  monthly_rent NUMERIC(12, 2),
  is_installment BOOLEAN NOT NULL DEFAULT FALSE,
  installment_years SMALLINT NOT NULL DEFAULT 0,
  source_type TEXT NOT NULL CHECK (source_type IN ('صفقة موثقة','معاينة ميدانية','طرح حكومي','إعلان مؤشر')),
  source_label TEXT NOT NULL,
  recorded_date DATE NOT NULL,
  location GEOMETRY(Point, 4326) NOT NULL,
  image_dhash CHAR(16), -- 64-bit Perceptual Difference Hash for Visual Duplicate Detection
  cv_finishing_class TEXT,
  is_excluded BOOLEAN NOT NULL DEFAULT FALSE,
  exclude_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_properties_loc_gist ON properties USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_properties_zone_usage ON properties (zone_id, usage, recorded_date DESC);
CREATE INDEX IF NOT EXISTS idx_properties_dhash ON properties (image_dhash) WHERE image_dhash IS NOT NULL;

-- 3. National 3D Building Footprints (BBOX & Martin MVT Vector Tile Source)
CREATE TABLE IF NOT EXISTS building_footprints_3d (
  id TEXT PRIMARY KEY,
  osm_id BIGINT,
  zone_id TEXT REFERENCES zones(id),
  usage TEXT NOT NULL,
  floors SMALLINT NOT NULL DEFAULT 4,
  footprint_m2 NUMERIC(10, 2) NOT NULL,
  base_ppm NUMERIC(12, 2),
  geom GEOMETRY(Polygon, 4326) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_buildings_geom_gist ON building_footprints_3d USING GIST (geom);

-- 4. TimescaleDB Hypertable for Quarterly Real Estate Price & Rent Time-Series
CREATE TABLE IF NOT EXISTS zone_market_timeseries (
  recorded_at TIMESTAMPTZ NOT NULL,
  zone_id TEXT NOT NULL REFERENCES zones(id),
  usage TEXT NOT NULL,
  median_ppm NUMERIC(12, 2) NOT NULL,
  median_monthly_rent NUMERIC(12, 2),
  sample_count INTEGER NOT NULL,
  iaao_cod_pct NUMERIC(5, 2),
  PRIMARY KEY (recorded_at, zone_id, usage)
);

SELECT create_hypertable('zone_market_timeseries', 'recorded_at', if_not_exists => TRUE);

-- 5. Append-Only Cryptographic SHA-256 Audit Chain (Immutability Trigger)
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  before_json JSONB,
  after_json JSONB,
  settings_version INTEGER,
  prev_hash CHAR(64) NOT NULL,
  entry_hash CHAR(64) NOT NULL
);

CREATE OR REPLACE FUNCTION prevent_audit_tampering() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'FRA 191 Security Violation: audit_log is append-only and immutable.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_immutable ON audit_log;
CREATE TRIGGER trg_audit_immutable
  BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_tampering();
