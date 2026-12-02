ALTER TABLE shows ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE shows ADD COLUMN space_url TEXT NOT NULL DEFAULT '';
ALTER TABLE shows ADD COLUMN expires INTEGER;
ALTER TABLE shows ADD COLUMN listed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE shows ADD COLUMN replay TEXT NOT NULL DEFAULT '';
-- Close an unfinished legacy broadcast at cutover. Preserve all historical rows.
UPDATE shows SET ended=unixepoch() WHERE ended IS NULL;
CREATE INDEX show_archive ON shows(listed,started DESC);
DELETE FROM limits WHERE action='chat';
