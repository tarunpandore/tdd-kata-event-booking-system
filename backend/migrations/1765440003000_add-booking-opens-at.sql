-- Up Migration
ALTER TABLE events ADD COLUMN booking_opens_at TIMESTAMPTZ NULL;
ALTER TABLE events ADD CONSTRAINT events_booking_opens_before_start_chk CHECK (booking_opens_at IS NULL OR booking_opens_at < starts_at);

-- Down Migration
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_booking_opens_before_start_chk;
ALTER TABLE events DROP COLUMN IF EXISTS booking_opens_at;
