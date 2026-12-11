CREATE INDEX IF NOT EXISTS idx_womps_quarter_last_updated ON Womps (quarter_id, last_updated DESC, id DESC, updated_by);
CREATE INDEX IF NOT EXISTS idx_womps_quarter_updated_by ON Womps (quarter_id, updated_by);
