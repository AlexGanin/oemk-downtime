CREATE TABLE routes (id TEXT PRIMARY KEY,body TEXT NOT NULL);
CREATE TABLE operations (id TEXT PRIMARY KEY REFERENCES equipment(id),route_id TEXT NOT NULL,body TEXT NOT NULL);
CREATE TABLE buffers (id TEXT PRIMARY KEY REFERENCES operations(id),capacity INTEGER NOT NULL CHECK(capacity>0));
CREATE TABLE batches (id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES production_orders(id));
CREATE TABLE transport_units (id TEXT PRIMARY KEY,batch_id TEXT NOT NULL REFERENCES batches(id),operation_id TEXT REFERENCES operations(id),last_at TEXT NOT NULL,finished INTEGER NOT NULL DEFAULT 0);
CREATE TABLE movements (session_id TEXT NOT NULL,unit_id TEXT NOT NULL,batch_id TEXT NOT NULL,from_id TEXT REFERENCES operations(id),to_id TEXT REFERENCES operations(id),at TEXT NOT NULL,PRIMARY KEY(session_id,unit_id,at));
CREATE INDEX idx_movements_time ON movements(session_id,at,unit_id);
CREATE INDEX idx_units_batch ON transport_units(batch_id,last_at);
