-- Up Migration
CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE RESTRICT,
  tickets INTEGER NOT NULL CHECK (tickets >= 1),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  total_price NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('confirmed', 'cancelled')),
  booked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  cancelled_at TIMESTAMPTZ,
  idempotency_key TEXT CHECK (char_length(idempotency_key) BETWEEN 8 AND 128),
  CHECK (total_price = unit_price * tickets),
  CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);

CREATE UNIQUE INDEX bookings_idem_uq ON bookings (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX bookings_user_idx ON bookings (user_id, booked_at DESC);
CREATE INDEX bookings_event_idx ON bookings (event_id);

ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON bookings FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON bookings FROM authenticated;
  END IF;
END $$;

-- Down Migration
DROP TABLE IF EXISTS bookings;
