INSERT INTO drones VALUES ('alpha', 1000), ('bravo', 2000);
INSERT INTO flights (id, drone_id, started_at, ended_at, end_observed, duration_s, sample_count, max_height_m, distance_m, batt_pct_start, batt_pct_end, mah_used, command_id)
VALUES ('flt_1', 'alpha', 10000, 90000, 1, 80, 81, 10, 342.9, 95, 93, 40, 'cmd_1'),
       ('flt_2', 'bravo', 200000, 260000, 0, 60, 30, 3, 0, 80, 79, NULL, NULL),
       ('flt_3', 'alpha', 300000, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);
INSERT INTO samples (drone_id, ts, flight_id, link, lat, lon, height_m, batt_pct, mode, armed, trip_state)
VALUES ('alpha', 10000, 'flt_1', 1, 1.0, 2.0, 0, 95, 'GUIDED', 1, 'uploading'),
       ('alpha', 11000, 'flt_1', 1, 1.0001, 2.0, 5, 95, 'GUIDED', 1, 'enroute'),
       ('alpha', 12000, 'flt_1', 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
       ('alpha', 13000, 'flt_1', 0, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
       ('alpha', 20000, 'flt_1', 1, 1.0002, 2.0, 4, 94, 'LAND', 1, 'landing');
INSERT INTO orders VALUES
 ('ord_1', 'delivered', '[{"name":"Bowl","qty":2}]', 'qfc', 'uplace', 'alpha', 'cmd_1', NULL, '{"order_id":"ord_1","drone_id":"alpha","from":"qfc","to":"uplace","route_path":[[1.0,2.0],[1.0002,2.0]],"length_m":500,"est_time_s":120,"issued_at":"x"}', 5000, 90000, NULL),
 ('ord_2', 'cancelled', '[{"name":"Wrap","qty":1}]', 'qfc', 'uplace', NULL, NULL, 'changed mind', NULL, 400000, 401000, 402000);
INSERT INTO order_events (order_id, seq, ts, status, source) VALUES
 ('ord_1', 1, 5000, 'placed', 'api'), ('ord_1', 2, 6000, 'accepted', 'api'), ('ord_1', 3, 6001, 'accepted', 'dispatch'),
 ('ord_1', 4, 6002, 'accepted', 'dispatch'), ('ord_1', 5, 7000, 'picked_up', 'api'), ('ord_1', 6, 8000, 'loaded', 'api'),
 ('ord_1', 7, 8001, 'loaded', 'dispatch'), ('ord_1', 8, 11000, 'in_flight', 'trip'), ('ord_1', 9, 90000, 'delivered', 'trip'),
 ('ord_2', 10, 400000, 'placed', 'api'), ('ord_2', 11, 401000, 'cancelled', 'api'), ('ord_2', 12, 402000, 'cancelled', 'api');
INSERT INTO command_events (drone_id, seq, command_id, ts, action, pad, status) VALUES
 ('alpha', 1, 'cmd_1', 8001, 'goto', 'uplace', 'queued'), ('alpha', 2, 'cmd_1', 11000, 'goto', 'uplace', 'in_progress'),
 ('alpha', 3, 'cmd_1', 90000, 'goto', 'uplace', 'done');
INSERT INTO messages VALUES ('alpha', 10500, 'Fence enabled', 6), ('alpha', 15000, 'GPS glitch', 2), ('bravo', 210000, 'Low battery', 4);
