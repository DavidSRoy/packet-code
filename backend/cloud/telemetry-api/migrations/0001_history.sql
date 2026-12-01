CREATE TABLE drones (id TEXT PRIMARY KEY, first_seen_at INTEGER NOT NULL);

CREATE TABLE samples (
  drone_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  laptop_ts INTEGER,
  flight_id TEXT,
  link INTEGER NOT NULL,
  lat REAL,
  lon REAL,
  lat_fc REAL,
  lon_fc REAL,
  alt_msl_m REAL,
  height_m REAL,
  vn_ms REAL,
  ve_ms REAL,
  vd_ms REAL,
  hdg_deg REAL,
  yaw_deg REAL,
  roll_deg REAL,
  pitch_deg REAL,
  mode TEXT,
  armed INTEGER,
  batt_v REAL,
  batt_a REAL,
  batt_pct REAL,
  batt_mah REAL,
  gps_fix INTEGER,
  sats INTEGER,
  gps_quality TEXT,
  gps_hacc_m REAL,
  gps_hdop REAL,
  pos_filtered INTEGER,
  rc_ok INTEGER,
  rc_rssi INTEGER,
  kill_switch_on INTEGER,
  backend_switch_on INTEGER,
  trip_state TEXT,
  trip_command_id TEXT,
  trip_item INTEGER,
  trip_items INTEGER,
  flyto_state TEXT,
  flyto_command_id TEXT,
  radio_gnd_db REAL,
  radio_gnd_noise_dbm REAL,
  radio_air_db REAL,
  radio_air_noise_dbm REAL,
  radio_rxerrors INTEGER,
  box_id INTEGER,
  box_tags INTEGER,
  box_x_m REAL,
  box_y_m REAL,
  box_z_m REAL,
  box_yaw_deg REAL,
  PRIMARY KEY (drone_id, ts)
) WITHOUT ROWID;
CREATE INDEX samples_flight ON samples (flight_id, ts) WHERE flight_id IS NOT NULL;

CREATE TABLE flights (
  id TEXT PRIMARY KEY, drone_id TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER, end_observed INTEGER,
  duration_s REAL, sample_count INTEGER, max_height_m REAL, max_ground_speed_ms REAL, distance_m REAL,
  batt_pct_start REAL, batt_pct_end REAL, mah_used REAL, min_batt_v REAL, gps_worst_quality TEXT,
  command_id TEXT, start_lat REAL, start_lon REAL, end_lat REAL, end_lon REAL);
CREATE INDEX flights_drone_started ON flights (drone_id, started_at);

CREATE TABLE messages (drone_id TEXT NOT NULL, ts INTEGER NOT NULL, text TEXT NOT NULL, severity INTEGER NOT NULL,
  PRIMARY KEY (drone_id, ts, text)) WITHOUT ROWID;

CREATE TABLE command_events (drone_id TEXT NOT NULL, seq INTEGER NOT NULL, command_id TEXT NOT NULL, ts INTEGER NOT NULL,
  action TEXT NOT NULL, pad TEXT, args TEXT, status TEXT NOT NULL, reason TEXT, PRIMARY KEY (drone_id, seq)) WITHOUT ROWID;

CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT NOT NULL, items TEXT NOT NULL, pickup TEXT NOT NULL, dropoff TEXT NOT NULL,
  drone_id TEXT, command_id TEXT, reason TEXT, flight_plan TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);

CREATE TABLE order_events (order_id TEXT NOT NULL, seq INTEGER NOT NULL, ts INTEGER NOT NULL, status TEXT NOT NULL,
  drone_id TEXT, command_id TEXT, reason TEXT, source TEXT NOT NULL CHECK (source IN ('api', 'dispatch', 'trip')),
  PRIMARY KEY (order_id, seq)) WITHOUT ROWID;
