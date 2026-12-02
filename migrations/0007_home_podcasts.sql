ALTER TABLE items ADD COLUMN featured INTEGER NOT NULL DEFAULT 0 CHECK(featured IN (0,1));
CREATE INDEX home_podcasts ON items(published DESC,id DESC)
WHERE kind='podcast' AND status='accepted' AND featured=1;
