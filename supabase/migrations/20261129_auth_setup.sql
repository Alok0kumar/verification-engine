-- ==============================================================================
-- E-Cell NIET EntryEngine: Admin & Volunteer Auth Integration
-- ==============================================================================

-- 1. Create Default Event with valid standard UUID
INSERT INTO events (id, name, event_date, venue, is_active)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'NIET E-CELL Startup Summit 2026',
    '2026-12-05 09:30:00+05:30',
    'Main Auditorium, NIET Campus, Greater Noida',
    true
)
ON CONFLICT (id) DO NOTHING;

-- 2. Helper function to assign or promote a user to staff (Admin or Volunteer)
CREATE OR REPLACE FUNCTION set_user_staff_role(
    p_email TEXT,
    p_role TEXT, -- 'admin' or 'volunteer'
    p_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_event_id UUID;
    v_target_name TEXT := p_name;
BEGIN
    -- Select default active event
    SELECT id INTO v_event_id FROM events WHERE is_active = true ORDER BY created_at DESC LIMIT 1;
    IF v_event_id IS NULL THEN
        v_event_id := '00000000-0000-0000-0000-000000000001'::uuid;
    END IF;

    -- Look up user in auth.users by email
    SELECT id, COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', split_part(email, '@', 1))
    INTO v_user_id, v_target_name
    FROM auth.users
    WHERE LOWER(email) = LOWER(p_email);

    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false, 
            'message', 'User ' || p_email || ' does not exist in Supabase Auth yet. Please add user in Authentication > Users first, then re-run this function.'
        );
    END IF;

    -- Upsert into event_staff
    INSERT INTO event_staff (event_id, user_id, email, name, role, is_active)
    VALUES (
        v_event_id,
        v_user_id,
        LOWER(p_email),
        COALESCE(p_name, v_target_name, 'Staff Member'),
        p_role,
        true
    )
    ON CONFLICT (event_id, user_id)
    DO UPDATE SET 
        role = EXCLUDED.role,
        name = COALESCE(EXCLUDED.name, event_staff.name),
        is_active = true;

    RETURN jsonb_build_object('success', true, 'message', 'Staff role ' || p_role || ' assigned to ' || p_email);
END;
$$;

-- 3. Trigger: Automatically link new auth signups to event_staff
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_event_id UUID;
    v_name TEXT;
    v_role TEXT := 'volunteer';
    v_existing_staff RECORD;
BEGIN
    SELECT id INTO v_event_id FROM events WHERE is_active = true ORDER BY created_at DESC LIMIT 1;
    IF v_event_id IS NULL THEN
        v_event_id := '00000000-0000-0000-0000-000000000001'::uuid;
    END IF;

    v_name := COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1));

    -- Check if pre-registered in event_staff by email
    SELECT * INTO v_existing_staff FROM event_staff 
    WHERE LOWER(email) = LOWER(NEW.email) AND event_id = v_event_id;

    IF FOUND THEN
        UPDATE event_staff 
        SET user_id = NEW.id, name = COALESCE(v_existing_staff.name, v_name)
        WHERE id = v_existing_staff.id;
    ELSE
        -- If this is the FIRST staff user, make them Admin automatically
        IF (SELECT COUNT(*) FROM event_staff WHERE role = 'admin') = 0 THEN
            v_role := 'admin';
        END IF;

        INSERT INTO event_staff (event_id, user_id, email, name, role, is_active)
        VALUES (v_event_id, NEW.id, LOWER(NEW.email), v_name, v_role, true)
        ON CONFLICT DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
