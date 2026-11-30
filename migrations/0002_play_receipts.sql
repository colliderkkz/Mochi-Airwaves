ALTER TABLE tickets ADD COLUMN served INTEGER NOT NULL DEFAULT 0;
CREATE INDEX ticket_expiry ON tickets(start);
CREATE INDEX session_expiry ON sessions(expires);
