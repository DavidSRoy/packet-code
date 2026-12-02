CREATE INDEX flights_started ON flights (started_at);
CREATE INDEX flights_command ON flights (command_id) WHERE command_id IS NOT NULL;
CREATE INDEX orders_created ON orders (created_at);
CREATE INDEX orders_status_created ON orders (status, created_at);
CREATE INDEX orders_command ON orders (command_id) WHERE command_id IS NOT NULL;
CREATE INDEX command_events_command ON command_events (command_id, seq);
CREATE INDEX command_events_ts ON command_events (ts);
CREATE INDEX messages_ts ON messages (ts);
