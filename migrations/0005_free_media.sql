ALTER TABLE items ADD COLUMN cover_key TEXT;
CREATE TABLE media_objects (key TEXT PRIMARY KEY, bytes INTEGER NOT NULL, mime TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX media_created ON media_objects(created);
CREATE INDEX item_media ON items(media);
CREATE INDEX item_cover ON items(cover_key);
CREATE TABLE media_usage (period TEXT PRIMARY KEY, bytes INTEGER NOT NULL);
INSERT INTO media_usage VALUES ('stored',0);
CREATE TRIGGER media_reserve BEFORE INSERT ON media_objects BEGIN
  SELECT CASE WHEN (SELECT bytes FROM media_usage WHERE period='stored') + NEW.bytes > 750000000 THEN RAISE(ABORT,'media capacity') END;
  UPDATE media_usage SET bytes=bytes+NEW.bytes WHERE period='stored';
END;
CREATE TRIGGER media_release AFTER DELETE ON media_objects BEGIN
  UPDATE media_usage SET bytes=bytes-OLD.bytes WHERE period='stored';
END;
CREATE INDEX oauth_expiry ON oauth(expires);
CREATE INDEX audience_presence ON audience(show,last);

CREATE TABLE room_budget(room TEXT PRIMARY KEY, started INTEGER NOT NULL, ended INTEGER);
CREATE INDEX room_budget_started ON room_budget(started);
