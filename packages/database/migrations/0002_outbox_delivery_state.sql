-- Delivery bookkeeping is mutable operational state; event facts remain append-only.
BEGIN;
CREATE TABLE platform.outbox_delivery (
  tenant_id uuid NOT NULL,
  event_id uuid NOT NULL,
  state text NOT NULL DEFAULT 'PENDING'
    CHECK (state IN ('PENDING', 'LEASED', 'PUBLISHED', 'RETRY')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  last_error_code text,
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, event_id),
  FOREIGN KEY (tenant_id, event_id)
    REFERENCES platform.outbox_events (tenant_id, id)
);
CREATE INDEX outbox_delivery_claim_idx
  ON platform.outbox_delivery (available_at, tenant_id)
  WHERE state IN ('PENDING', 'RETRY');
ALTER TABLE platform.outbox_delivery ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.outbox_delivery FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON platform.outbox_delivery
  USING (tenant_id = platform.current_tenant_id())
  WITH CHECK (tenant_id = platform.current_tenant_id());
-- published_at on the immutable event is intentionally not used. Delivery state lives here.
ALTER TABLE platform.outbox_events DROP COLUMN published_at;
COMMIT;
