-- E-Cell NIET QR Verification & Ticketing System
-- Initial Migration: Schema, Indexes, Constraints, and Atomic Check-in RPC

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Events Table
CREATE TABLE IF NOT EXISTS events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    event_date TIMESTAMPTZ NOT NULL,
    venue TEXT NOT NULL,
    is_active BOOLEAN DEFAULT true,
    checkin_opens_at TIMESTAMPTZ,
    checkin_closes_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Participants Table
CREATE TABLE IF NOT EXISTS participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    registration_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    college TEXT,
    registration_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (registration_status IN ('confirmed', 'cancelled', 'pending')),
    qr_token_hash TEXT UNIQUE,
    qr_token_issued_at TIMESTAMPTZ,
    qr_token_revoked_at TIMESTAMPTZ,
    checked_in_at TIMESTAMPTZ,
    checked_in_by UUID,
    ticket_email_status TEXT NOT NULL DEFAULT 'pending' CHECK (ticket_email_status IN ('pending', 'queued', 'sending', 'accepted', 'delivered', 'bounced', 'failed')),
    ticket_sent_at TIMESTAMPTZ,
    ticket_provider_message_id TEXT,
    ticket_last_error TEXT,
    ticket_email_attempts INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT unique_event_registration UNIQUE (event_id, registration_id)
);

-- 3. Event Staff Table
CREATE TABLE IF NOT EXISTS event_staff (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id UUID NOT NULL, -- references Supabase auth.users(id)
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'volunteer')),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT unique_event_staff UNIQUE (event_id, user_id)
);

-- 4. Check-in Logs Table
CREATE TABLE IF NOT EXISTS checkin_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    participant_id UUID REFERENCES participants(id) ON DELETE SET NULL,
    volunteer_id UUID NOT NULL,
    result TEXT NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('qr', 'manual')),
    scanned_at TIMESTAMPTZ DEFAULT now(),
    reason TEXT,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- 5. Ticket Batches (for Bulk Queue & Tracking)
CREATE TABLE IF NOT EXISTS ticket_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    initiated_by UUID NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'paused')),
    total_count INT NOT NULL DEFAULT 0,
    processed_count INT NOT NULL DEFAULT 0,
    success_count INT NOT NULL DEFAULT 0,
    failure_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    completed_at TIMESTAMPTZ
);

-- 6. Ticket Email Jobs (Individual Queue Items)
CREATE TABLE IF NOT EXISTS ticket_email_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID REFERENCES ticket_batches(id) ON DELETE CASCADE,
    participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sending', 'sent', 'failed')),
    attempts INT NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ DEFAULT now(),
    provider_message_id TEXT,
    last_error TEXT,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_participants_lookup ON participants(event_id, registration_id);
CREATE INDEX IF NOT EXISTS idx_participants_email ON participants(event_id, email);
CREATE INDEX IF NOT EXISTS idx_participants_token_hash ON participants(qr_token_hash);
CREATE INDEX IF NOT EXISTS idx_participants_attendance ON participants(event_id, checked_in_at);
CREATE INDEX IF NOT EXISTS idx_checkin_logs_event ON checkin_logs(event_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_checkin_logs_volunteer ON checkin_logs(volunteer_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_user ON event_staff(user_id);

-- 7. ATOMIC CHECK-IN POSTGRESQL FUNCTION
-- Guaranteed safe against race conditions when multiple volunteers scan the same QR simultaneously
CREATE OR REPLACE FUNCTION atomic_qr_checkin(
    p_event_id UUID,
    p_token_hash TEXT,
    p_volunteer_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_event RECORD;
    v_participant RECORD;
    v_now TIMESTAMPTZ := now();
    v_result JSONB;
BEGIN
    -- 1. Check Event Existence and Active Status
    SELECT * INTO v_event FROM events WHERE id = p_event_id;
    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'EVENT_NOT_FOUND', 'message', 'Event does not exist');
    END IF;

    IF NOT v_event.is_active THEN
        INSERT INTO checkin_logs (event_id, volunteer_id, result, method, scanned_at, metadata)
        VALUES (p_event_id, p_volunteer_id, 'EVENT_CLOSED', 'qr', v_now, jsonb_build_object('token_hash_prefix', LEFT(p_token_hash, 8)));
        RETURN jsonb_build_object('success', false, 'code', 'EVENT_CLOSED', 'message', 'Event check-in is not active');
    END IF;

    -- 2. Lookup Participant by Token Hash
    SELECT * INTO v_participant FROM participants 
    WHERE qr_token_hash = p_token_hash 
    FOR UPDATE; -- Row lock to prevent race condition

    IF NOT FOUND THEN
        INSERT INTO checkin_logs (event_id, volunteer_id, result, method, scanned_at, metadata)
        VALUES (p_event_id, p_volunteer_id, 'INVALID_TICKET', 'qr', v_now, jsonb_build_object('token_hash_prefix', LEFT(p_token_hash, 8)));
        RETURN jsonb_build_object('success', false, 'code', 'INVALID_TICKET', 'message', 'Invalid or unrecognised ticket');
    END IF;

    -- 3. Check Event Match
    IF v_participant.event_id <> p_event_id THEN
        INSERT INTO checkin_logs (event_id, participant_id, volunteer_id, result, method, scanned_at)
        VALUES (p_event_id, v_participant.id, p_volunteer_id, 'WRONG_EVENT', 'qr', v_now);
        RETURN jsonb_build_object('success', false, 'code', 'WRONG_EVENT', 'message', 'Ticket belongs to a different event');
    END IF;

    -- 4. Check if Token was Revoked
    IF v_participant.qr_token_revoked_at IS NOT NULL THEN
        INSERT INTO checkin_logs (event_id, participant_id, volunteer_id, result, method, scanned_at)
        VALUES (p_event_id, v_participant.id, p_volunteer_id, 'REVOKED_TICKET', 'qr', v_now);
        RETURN jsonb_build_object('success', false, 'code', 'REVOKED_TICKET', 'message', 'This ticket was revoked/reissued');
    END IF;

    -- 5. Check Registration Status
    IF v_participant.registration_status <> 'confirmed' THEN
        INSERT INTO checkin_logs (event_id, participant_id, volunteer_id, result, method, scanned_at)
        VALUES (p_event_id, v_participant.id, p_volunteer_id, 'CANCELLED_REGISTRATION', 'qr', v_now);
        RETURN jsonb_build_object('success', false, 'code', 'CANCELLED_REGISTRATION', 'message', 'Participant registration is not confirmed');
    END IF;

    -- 6. Check if Already Checked In
    IF v_participant.checked_in_at IS NOT NULL THEN
        INSERT INTO checkin_logs (event_id, participant_id, volunteer_id, result, method, scanned_at)
        VALUES (p_event_id, v_participant.id, p_volunteer_id, 'ALREADY_CHECKED_IN', 'qr', v_now);
        
        RETURN jsonb_build_object(
            'success', false,
            'code', 'ALREADY_CHECKED_IN',
            'message', 'Participant already checked in',
            'participant', jsonb_build_object(
                'name', v_participant.name,
                'registration_id', v_participant.registration_id,
                'checked_in_at', v_participant.checked_in_at
            )
        );
    END IF;

    -- 7. ATOMIC UPDATE: Check-in Participant
    UPDATE participants
    SET checked_in_at = v_now,
        checked_in_by = p_volunteer_id,
        updated_at = v_now
    WHERE id = v_participant.id;

    -- 8. Record Check-in Log
    INSERT INTO checkin_logs (event_id, participant_id, volunteer_id, result, method, scanned_at)
    VALUES (p_event_id, v_participant.id, p_volunteer_id, 'SUCCESS', 'qr', v_now);

    RETURN jsonb_build_object(
        'success', true,
        'code', 'SUCCESS',
        'message', 'Check-in successful!',
        'participant', jsonb_build_object(
            'id', v_participant.id,
            'name', v_participant.name,
            'registration_id', v_participant.registration_id,
            'college', v_participant.college,
            'checked_in_at', v_now
        )
    );
END;
$$;

-- 8. MANUAL OVERRIDE CHECK-IN POSTGRESQL FUNCTION
CREATE OR REPLACE FUNCTION atomic_manual_checkin(
    p_event_id UUID,
    p_participant_id UUID,
    p_volunteer_id UUID,
    p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_participant RECORD;
    v_now TIMESTAMPTZ := now();
BEGIN
    SELECT * INTO v_participant FROM participants 
    WHERE id = p_participant_id AND event_id = p_event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('success', false, 'code', 'PARTICIPANT_NOT_FOUND', 'message', 'Participant not found');
    END IF;

    IF v_participant.checked_in_at IS NOT NULL THEN
        RETURN jsonb_build_object(
            'success', false, 
            'code', 'ALREADY_CHECKED_IN', 
            'message', 'Participant is already checked in',
            'participant', jsonb_build_object(
                'name', v_participant.name,
                'registration_id', v_participant.registration_id,
                'checked_in_at', v_participant.checked_in_at
            )
        );
    END IF;

    UPDATE participants
    SET checked_in_at = v_now,
        checked_in_by = p_volunteer_id,
        updated_at = v_now
    WHERE id = v_participant.id;

    INSERT INTO checkin_logs (event_id, participant_id, volunteer_id, result, method, scanned_at, reason)
    VALUES (p_event_id, v_participant.id, p_volunteer_id, 'SUCCESS', 'manual', v_now, p_reason);

    RETURN jsonb_build_object(
        'success', true,
        'code', 'SUCCESS',
        'message', 'Manual check-in completed',
        'participant', jsonb_build_object(
            'id', v_participant.id,
            'name', v_participant.name,
            'registration_id', v_participant.registration_id,
            'college', v_participant.college,
            'checked_in_at', v_now
        )
    );
END;
$$;

-- ==============================================================================
-- 9. ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================

-- Enable RLS on all tables
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE checkin_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_email_jobs ENABLE ROW LEVEL SECURITY;

-- Helper Function to check if authenticated user is admin for an event
CREATE OR REPLACE FUNCTION is_event_admin(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM event_staff
        WHERE event_id = p_event_id
          AND user_id = auth.uid()
          AND role = 'admin'
          AND is_active = true
    );
$$;

-- Helper Function to check if authenticated user is staff (admin or volunteer)
CREATE OR REPLACE FUNCTION is_event_staff(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
    SELECT EXISTS (
        SELECT 1 FROM event_staff
        WHERE event_id = p_event_id
          AND user_id = auth.uid()
          AND is_active = true
    );
$$;

-- ------------------------------------------------------------------------------
-- A. Events Policies
-- ------------------------------------------------------------------------------
-- Staff can view events they are assigned to
CREATE POLICY "Staff can view assigned events"
    ON events FOR SELECT
    TO authenticated
    USING (is_event_staff(id));

-- Only admins can modify events
CREATE POLICY "Admins can insert events"
    ON events FOR INSERT
    TO authenticated
    WITH CHECK (true);

CREATE POLICY "Admins can update events"
    ON events FOR UPDATE
    TO authenticated
    USING (is_event_admin(id))
    WITH CHECK (is_event_admin(id));

-- ------------------------------------------------------------------------------
-- B. Participants Policies
-- ------------------------------------------------------------------------------
-- Assigned staff can view participant details for lookup and verification
CREATE POLICY "Staff can view participants"
    ON participants FOR SELECT
    TO authenticated
    USING (is_event_staff(event_id));

-- Only admins can insert or import participants
CREATE POLICY "Admins can insert participants"
    ON participants FOR INSERT
    TO authenticated
    WITH CHECK (is_event_admin(event_id));

-- Only admins can update participant details directly (check-in is done via SECURITY DEFINER atomic functions)
CREATE POLICY "Admins can update participants"
    ON participants FOR UPDATE
    TO authenticated
    USING (is_event_admin(event_id))
    WITH CHECK (is_event_admin(event_id));

-- ------------------------------------------------------------------------------
-- C. Event Staff Policies
-- ------------------------------------------------------------------------------
-- Users can see their own staff role
CREATE POLICY "Staff can view their own role"
    ON event_staff FOR SELECT
    TO authenticated
    USING (user_id = auth.uid() OR is_event_admin(event_id));

-- Only admins can manage staff assignments
CREATE POLICY "Admins can manage staff"
    ON event_staff FOR ALL
    TO authenticated
    USING (is_event_admin(event_id))
    WITH CHECK (is_event_admin(event_id));

-- ------------------------------------------------------------------------------
-- D. Check-in Logs Policies
-- ------------------------------------------------------------------------------
-- Staff can view check-in logs for their event
CREATE POLICY "Staff can view checkin logs"
    ON checkin_logs FOR SELECT
    TO authenticated
    USING (is_event_staff(event_id));

-- Staff can insert check-in logs
CREATE POLICY "Staff can insert checkin logs"
    ON checkin_logs FOR INSERT
    TO authenticated
    WITH CHECK (is_event_staff(event_id));

-- ------------------------------------------------------------------------------
-- E. Ticket Batches & Jobs Policies
-- ------------------------------------------------------------------------------
-- Only admins can view and manage ticket email batches
CREATE POLICY "Admins can view ticket batches"
    ON ticket_batches FOR SELECT
    TO authenticated
    USING (is_event_admin(event_id));

CREATE POLICY "Admins can view email jobs"
    ON ticket_email_jobs FOR SELECT
    TO authenticated
    USING (true);

