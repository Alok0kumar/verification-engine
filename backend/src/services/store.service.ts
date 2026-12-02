import { getSupabase } from '../config/supabase.js';
import { generateTicketToken, hashTicketToken } from '../utils/crypto.js';
import { generateTicketPdf } from './pdf.service.js';
import { sendTicketEmail } from './email.service.js';

export interface EventRecord {
  id: string;
  name: string;
  event_date: string;
  venue: string;
  is_active: boolean;
  checkin_opens_at?: string;
  checkin_closes_at?: string;
  created_at: string;
}

export interface ParticipantRecord {
  id: string;
  event_id: string;
  registration_id: string;
  name: string;
  email: string;
  phone?: string;
  college?: string;
  registration_status: 'confirmed' | 'cancelled' | 'pending';
  qr_token_raw?: string; // transient, only for initial generation/display
  qr_token_hash?: string;
  qr_token_issued_at?: string;
  qr_token_revoked_at?: string;
  checked_in_at?: string;
  checked_in_by?: string;
  ticket_email_status: 'pending' | 'queued' | 'sending' | 'accepted' | 'delivered' | 'bounced' | 'failed';
  ticket_sent_at?: string;
  ticket_provider_message_id?: string;
  ticket_last_error?: string;
  ticket_email_attempts: number;
  created_at: string;
  updated_at: string;
}

export interface CheckinLogRecord {
  id: string;
  event_id: string;
  participant_id?: string;
  participant_name?: string;
  registration_id?: string;
  volunteer_id: string;
  volunteer_name?: string;
  result: 'SUCCESS' | 'ALREADY_CHECKED_IN' | 'INVALID_TICKET' | 'REVOKED_TICKET' | 'CANCELLED_REGISTRATION' | 'WRONG_EVENT' | 'EVENT_CLOSED' | 'UNAUTHORIZED';
  method: 'qr' | 'manual';
  scanned_at: string;
  reason?: string;
  metadata?: any;
}

// In-Memory fallback store with seeded sample event for instantaneous testing
const memoryStore = {
  events: [
    {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'NIET E-CELL Startup Summit & Hackathon 2026',
      event_date: 'Saturday, Dec 5, 2026 • 09:30 AM IST',
      venue: 'Main Auditorium, NIET Campus, Greater Noida',
      is_active: true,
      created_at: new Date().toISOString(),
    }
  ] as EventRecord[],
  participants: [
    {
      id: 'p-001',
      event_id: '00000000-0000-0000-0000-000000000001',
      registration_id: 'ECELL-2026-001',
      name: 'Aarav Sharma',
      email: 'aarav.sharma@example.com',
      phone: '+91 98765 43210',
      college: 'NIET Greater Noida',
      registration_status: 'confirmed',
      qr_token_hash: hashTicketToken('demo-token-aarav-2026'),
      qr_token_issued_at: new Date().toISOString(),
      ticket_email_status: 'accepted',
      ticket_sent_at: new Date().toISOString(),
      ticket_email_attempts: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'p-002',
      event_id: '00000000-0000-0000-0000-000000000001',
      registration_id: 'ECELL-2026-002',
      name: 'Ananya Verma',
      email: 'ananya.verma@example.com',
      phone: '+91 98765 12345',
      college: 'IIT Delhi',
      registration_status: 'confirmed',
      qr_token_hash: hashTicketToken('demo-token-ananya-2026'),
      qr_token_issued_at: new Date().toISOString(),
      ticket_email_status: 'accepted',
      ticket_sent_at: new Date().toISOString(),
      ticket_email_attempts: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    {
      id: 'p-003',
      event_id: '00000000-0000-0000-0000-000000000001',
      registration_id: 'ECELL-2026-003',
      name: 'Rohan Gupta',
      email: 'rohan.gupta@example.com',
      phone: '+91 99887 76655',
      college: 'NIET Greater Noida',
      registration_status: 'confirmed',
      qr_token_hash: hashTicketToken('demo-token-rohan-2026'),
      qr_token_issued_at: new Date().toISOString(),
      ticket_email_status: 'pending',
      ticket_email_attempts: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
  ] as ParticipantRecord[],
  logs: [] as CheckinLogRecord[],
  staff: [
    {
      id: 'staff-admin-1',
      event_id: '00000000-0000-0000-0000-000000000001',
      user_id: 'admin-user-01',
      email: 'admin@ecellniet.com',
      name: 'Lead Organizer',
      role: 'admin',
      is_active: true
    },
    {
      id: 'staff-vol-1',
      event_id: '00000000-0000-0000-0000-000000000001',
      user_id: 'vol-user-01',
      email: 'gate1@ecellniet.com',
      name: 'Gate Volunteer 1',
      role: 'volunteer',
      is_active: true
    }
  ]
};

export class StoreService {
  /**
   * Retrieves active events or default event.
   * If caller is a volunteer, strictly scopes to the specific event(s) they are assigned to.
   */
  static async getEvents(caller?: { id: string; email: string; role: 'admin' | 'volunteer'; isActive?: boolean }): Promise<EventRecord[]> {
    const supabase = getSupabase();
    if (supabase) {
      if (caller && caller.role === 'volunteer') {
        if (caller.isActive === false) {
          return []; // Terminated volunteer cannot view any events
        }

        const userEmail = caller.email?.toLowerCase();
        const { data: staffAssignments } = await supabase
          .from('event_staff')
          .select('event_id')
          .or(`user_id.eq.${caller.id},email.eq.${userEmail}`)
          .eq('is_active', true);

        if (!staffAssignments || staffAssignments.length === 0) {
          return [];
        }

        const allowedEventIds = staffAssignments.map(s => s.event_id);
        const { data: allowedEvents } = await supabase
          .from('events')
          .select('*')
          .in('id', allowedEventIds)
          .order('created_at', { ascending: false });

        return allowedEvents || [];
      }

      const { data, error } = await supabase.from('events').select('*').order('created_at', { ascending: false });
      if (!error && data && data.length > 0) return data;
    }

    if (caller && caller.role === 'volunteer') {
      const userEmail = caller.email?.toLowerCase();
      const allowed = memoryStore.staff
        .filter(s => (s.user_id === caller.id || s.email.toLowerCase() === userEmail) && s.is_active)
        .map(s => s.event_id);
      return memoryStore.events.filter(e => allowed.includes(e.id));
    }

    return memoryStore.events;
  }

  static async getEventById(eventId: string): Promise<EventRecord | null> {
    const supabase = getSupabase();
    if (supabase) {
      const { data } = await supabase.from('events').select('*').eq('id', eventId).single();
      if (data) return data;
    }
    return memoryStore.events.find(e => e.id === eventId) || null;
  }

  static async createEvent(details: { name: string; event_date: string; venue: string; is_active?: boolean; adminUserId?: string; adminEmail?: string }): Promise<EventRecord> {
    const supabase = getSupabase();
    
    // Sanitize and safely parse event_date into valid ISO string for PostgreSQL TIMESTAMPTZ
    let dbEventDate = new Date().toISOString();
    try {
      const cleanInput = details.event_date.replace(/[•|]/g, ' ').replace(/\s+/g, ' ').trim();
      const parsed = new Date(cleanInput);
      if (!isNaN(parsed.getTime())) {
        dbEventDate = parsed.toISOString();
      }
    } catch (e) {
      dbEventDate = new Date().toISOString();
    }

    const newEvent: EventRecord = {
      id: crypto.randomUUID(),
      name: details.name.trim(),
      event_date: dbEventDate,
      venue: details.venue.trim(),
      is_active: details.is_active ?? true,
      created_at: new Date().toISOString()
    };

    if (supabase) {
      const { data, error } = await supabase.from('events').insert({
        id: newEvent.id,
        name: newEvent.name,
        event_date: newEvent.event_date,
        venue: newEvent.venue,
        is_active: newEvent.is_active
      }).select().single();

      if (error) {
        console.error('Supabase event insert error:', error);
        throw new Error(`Failed to create event in Supabase: ${error.message}`);
      }

      if (data) {
        // Assign caller admin to event_staff table
        const adminId = details.adminUserId || '193b0095-bdff-4759-adcb-22ead6140a05';
        const adminEmail = details.adminEmail || 'ecellniet@niet.co.in';

        try {
          await supabase.from('event_staff').insert({
            event_id: data.id,
            user_id: adminId,
            email: adminEmail,
            name: 'Tech Head',
            role: 'admin',
            is_active: true
          });
        } catch (staffErr: any) {
          console.warn('Could not insert admin to event_staff, event created:', staffErr.message);
        }

        return data;
      }
    }

    memoryStore.events.unshift(newEvent);
    return newEvent;
  }

  /**
   * Updates an event's active status (Close Entry / Reopen Entry / End Event)
   */
  static async updateEventStatus(
    eventId: string,
    options: { is_active?: boolean; is_ended?: boolean; action?: 'open' | 'close' | 'end' } | boolean
  ): Promise<EventRecord> {
    const supabase = getSupabase();
    const now = new Date().toISOString();

    const currentEvent = await this.getEventById(eventId);
    if (!currentEvent) {
      throw new Error('Event not found');
    }

    // STRICT LOCK: Once an event has ended, it can NEVER be restarted or reopened
    if (currentEvent.checkin_closes_at) {
      throw new Error('This event has already ended permanently and cannot be restarted or reopened.');
    }

    let newIsActive = currentEvent.is_active;
    let newClosesAt: string | null = currentEvent.checkin_closes_at || null;

    if (typeof options === 'boolean') {
      newIsActive = options;
    } else {
      if (options.action === 'end' || options.is_ended) {
        newIsActive = false;
        newClosesAt = now;
      } else if (options.action === 'close') {
        newIsActive = false;
        newClosesAt = null;
      } else if (options.action === 'open') {
        newIsActive = true;
        newClosesAt = null;
      } else if (typeof options.is_active === 'boolean') {
        newIsActive = options.is_active;
      }
    }

    if (supabase) {
      const { data, error } = await supabase
        .from('events')
        .update({
          is_active: newIsActive,
          checkin_closes_at: newClosesAt,
          updated_at: now
        })
        .eq('id', eventId)
        .select()
        .single();

      if (error) {
        console.error('Supabase updateEventStatus error:', error);
        throw new Error(`Failed to update event status in Supabase: ${error.message}`);
      }

      // Sync memory store
      const memIndex = memoryStore.events.findIndex(e => e.id === eventId);
      if (memIndex !== -1) {
        memoryStore.events[memIndex].is_active = newIsActive;
        memoryStore.events[memIndex].checkin_closes_at = newClosesAt || undefined;
      }

      return data;
    }

    currentEvent.is_active = newIsActive;
    currentEvent.checkin_closes_at = newClosesAt || undefined;
    return currentEvent;
  }

  /**
   * Retrieves participants for an event
   */
  static async getParticipants(eventId: string, search?: string): Promise<ParticipantRecord[]> {
    const supabase = getSupabase();
    if (supabase) {
      let query = supabase.from('participants').select('*').eq('event_id', eventId).order('created_at', { ascending: false });
      if (search) {
        query = query.or(`name.ilike.%${search}%,registration_id.ilike.%${search}%,email.ilike.%${search}%`);
      }
      const { data } = await query;
      if (data) return data;
    }

    let results = memoryStore.participants.filter(p => p.event_id === eventId);
    if (search) {
      const q = search.toLowerCase();
      results = results.filter(p => 
        p.name.toLowerCase().includes(q) || 
        p.registration_id.toLowerCase().includes(q) || 
        p.email.toLowerCase().includes(q)
      );
    }
    return results;
  }

  /**
   * Registers a single individual participant with auto-generated registration ID
   * and cryptographically signed QR token.
   */
  static async registerParticipant(
    eventId: string,
    details: { name: string; email: string; phone?: string; college?: string; registration_id?: string }
  ): Promise<ParticipantRecord> {
    const existing = await this.getParticipants(eventId);
    const existingRegMap = new Set(existing.map(p => p.registration_id.toLowerCase()));

    let regIdClean = details.registration_id?.trim();
    if (!regIdClean) {
      // Auto-generate sequential Registration ID: e.g. REG00001
      let seq = existing.length + 1;
      regIdClean = `REG${String(seq).padStart(5, '0')}`;
      while (existingRegMap.has(regIdClean.toLowerCase())) {
        seq++;
        regIdClean = `REG${String(seq).padStart(5, '0')}`;
      }
    } else if (existingRegMap.has(regIdClean.toLowerCase())) {
      throw new Error(`Registration ID '${regIdClean}' is already registered for this event.`);
    }

    const rawToken = generateTicketToken(eventId, regIdClean);
    const tokenHash = hashTicketToken(rawToken);

    const newParticipant: ParticipantRecord = {
      id: `p-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      event_id: eventId,
      registration_id: regIdClean,
      name: details.name.trim(),
      email: details.email.trim().toLowerCase(),
      phone: details.phone?.trim() || '',
      college: details.college?.trim() || 'NIET Greater Noida',
      registration_status: 'confirmed',
      qr_token_raw: rawToken,
      qr_token_hash: tokenHash,
      qr_token_issued_at: new Date().toISOString(),
      ticket_email_status: 'pending',
      ticket_email_attempts: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    memoryStore.participants.unshift(newParticipant);

    const supabase = getSupabase();
    if (supabase) {
      const { data, error } = await supabase.from('participants').insert({
        event_id: newParticipant.event_id,
        registration_id: newParticipant.registration_id,
        name: newParticipant.name,
        email: newParticipant.email,
        phone: newParticipant.phone,
        college: newParticipant.college,
        registration_status: newParticipant.registration_status,
        qr_token_hash: newParticipant.qr_token_hash,
        qr_token_issued_at: newParticipant.qr_token_issued_at,
        ticket_email_status: 'pending'
      }).select().single();

      if (error) {
        console.error('Supabase registerParticipant error:', error);
        throw new Error(`Failed to save participant in database: ${error.message}`);
      }
      if (data) {
        newParticipant.id = data.id;
      }
    }

    return newParticipant;
  }

  /**
   * Imports or creates participants with strict validation
   */
  static async importParticipants(
    eventId: string, 
    records: Array<{ registration_id?: string; name: string; email: string; phone?: string; college?: string }>
  ) {
    const existing = await this.getParticipants(eventId);
    const existingRegMap = new Set(existing.map(p => p.registration_id.toLowerCase()));
    const existingEmailMap = new Set(existing.map(p => p.email.toLowerCase()));

    const validRows: ParticipantRecord[] = [];
    const duplicates: string[] = [];
    const invalid: Array<{ row: any; reason: string }> = [];
    let seq = existing.length + 1;

    for (const row of records) {
      if (!row.name || !row.email) {
        invalid.push({ row, reason: 'Missing name or email' });
        continue;
      }

      const emailClean = row.email.trim().toLowerCase();
      if (existingEmailMap.has(emailClean)) {
        duplicates.push(row.registration_id?.trim() || emailClean);
        continue;
      }

      let regIdClean = row.registration_id?.trim();
      if (!regIdClean) {
        regIdClean = `REG${String(seq).padStart(5, '0')}`;
        while (existingRegMap.has(regIdClean.toLowerCase())) {
          seq++;
          regIdClean = `REG${String(seq).padStart(5, '0')}`;
        }
        seq++;
      } else if (existingRegMap.has(regIdClean.toLowerCase())) {
        duplicates.push(regIdClean);
        continue;
      }

      existingRegMap.add(regIdClean.toLowerCase());
      existingEmailMap.add(emailClean);

      const rawToken = generateTicketToken(eventId, regIdClean);
      const tokenHash = hashTicketToken(rawToken);

      const newParticipant: ParticipantRecord = {
        id: `p-${Date.now()}-${Math.random().toString(36).substring(7)}`,
        event_id: eventId,
        registration_id: regIdClean,
        name: row.name.trim(),
        email: row.email.trim().toLowerCase(),
        phone: row.phone?.trim(),
        college: row.college?.trim(),
        registration_status: 'confirmed',
        qr_token_raw: rawToken,
        qr_token_hash: tokenHash,
        qr_token_issued_at: new Date().toISOString(),
        ticket_email_status: 'pending',
        ticket_email_attempts: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      validRows.push(newParticipant);
      memoryStore.participants.push(newParticipant);

      const supabase = getSupabase();
      if (supabase) {
        await supabase.from('participants').insert({
          event_id: newParticipant.event_id,
          registration_id: newParticipant.registration_id,
          name: newParticipant.name,
          email: newParticipant.email,
          phone: newParticipant.phone,
          college: newParticipant.college,
          registration_status: newParticipant.registration_status,
          qr_token_hash: newParticipant.qr_token_hash,
          qr_token_issued_at: newParticipant.qr_token_issued_at,
          ticket_email_status: 'pending'
        });
      }
    }

    return {
      total: records.length,
      importedCount: validRows.length,
      duplicatesCount: duplicates.length,
      invalidCount: invalid.length,
      duplicates,
      invalid
    };
  }

  /**
   * Generates tickets for participants without active tokens
   */
  static async generateTicketsForEligible(eventId: string): Promise<{ generated: number; tokenPairs: Array<{ registrationId: string; rawToken: string }> }> {
    const participants = memoryStore.participants.filter(p => p.event_id === eventId && p.registration_status === 'confirmed');
    let generated = 0;
    const tokenPairs: Array<{ registrationId: string; rawToken: string }> = [];

    for (const p of participants) {
      if (!p.qr_token_hash) {
        const rawToken = generateTicketToken();
        p.qr_token_raw = rawToken;
        p.qr_token_hash = hashTicketToken(rawToken);
        p.qr_token_issued_at = new Date().toISOString();
        p.updated_at = new Date().toISOString();
        generated++;
        tokenPairs.push({ registrationId: p.registration_id, rawToken });
      } else if (p.qr_token_raw) {
        tokenPairs.push({ registrationId: p.registration_id, rawToken: p.qr_token_raw });
      }
    }

    return { generated, tokenPairs };
  }

  /**
   * Bulk Dispatch Emails with PDF tickets
   */
  private static activeDispatches = new Set<string>();

  static async startBackgroundDispatch(eventId: string): Promise<{
    started: boolean;
    alreadyRunning?: boolean;
    pendingCount: number;
    message: string;
  }> {
    const event = await this.getEventById(eventId);
    if (!event) throw new Error('Event not found');

    if (this.activeDispatches.has(eventId)) {
      return {
        started: false,
        alreadyRunning: true,
        pendingCount: 0,
        message: 'Email dispatch is already running in the background for this event.'
      };
    }

    const allParticipants = await this.getParticipants(eventId);
    const pending = allParticipants.filter(
      p => p.registration_status === 'confirmed' &&
      p.ticket_email_status !== 'delivered' &&
      p.ticket_email_status !== 'accepted'
    );

    if (pending.length === 0) {
      return {
        started: false,
        pendingCount: 0,
        message: 'All confirmed participants have already received their pass.'
      };
    }

    this.activeDispatches.add(eventId);
    this.dispatchPendingEmails(eventId)
      .then((res) => {
        console.log(`[Background Dispatch Completed] event=${eventId} total=${res.total} sent=${res.sent} failed=${res.failed}`);
      })
      .catch((err) => {
        console.error(`[Background Dispatch Error] event=${eventId}`, err);
      })
      .finally(() => {
        this.activeDispatches.delete(eventId);
      });

    return {
      started: true,
      pendingCount: pending.length,
      message: `Dispatch started in the background for ${pending.length} pending participant(s).`
    };
  }

  static async sendSingleParticipantEmail(eventId: string, participantId: string): Promise<{
    success: boolean;
    status: 'accepted' | 'failed';
    error?: string;
  }> {
    const event = await this.getEventById(eventId);
    if (!event) throw new Error('Event not found');

    const participants = await this.getParticipants(eventId);
    const p = participants.find(part => part.id === participantId);
    if (!p) throw new Error('Participant not found');

    const supabase = getSupabase();
    const now = new Date().toISOString();
    const rawToken = p.qr_token_raw || generateTicketToken(eventId, p.registration_id);
    const tokenHash = p.qr_token_hash || hashTicketToken(rawToken);
    const issuedAt = p.qr_token_issued_at || now;

    const pdfBuffer = await generateTicketPdf({
      eventName: event.name,
      eventDate: event.event_date,
      venue: event.venue,
      participantName: p.name,
      registrationId: p.registration_id,
      email: p.email,
      college: p.college,
      token: rawToken
    });

    const result = await sendTicketEmail({
      toEmail: p.email,
      participantName: p.name,
      eventName: event.name,
      eventDate: event.event_date,
      venue: event.venue,
      pdfBuffer,
      registrationId: p.registration_id
    });

    const attempts = (p.ticket_email_attempts || 0) + 1;
    const newStatus: 'accepted' | 'failed' = result.success ? 'accepted' : 'failed';

    if (supabase) {
      await supabase
        .from('participants')
        .update({
          qr_token_hash: tokenHash,
          qr_token_issued_at: issuedAt,
          ticket_email_attempts: attempts,
          ticket_sent_at: now,
          ticket_email_status: newStatus,
          ticket_provider_message_id: result.success ? result.messageId : p.ticket_provider_message_id,
          ticket_last_error: result.success ? null : (result.error || 'Email send failed'),
          updated_at: now
        })
        .eq('id', p.id);
    }

    p.qr_token_raw = rawToken;
    p.qr_token_hash = tokenHash;
    p.qr_token_issued_at = issuedAt;
    p.ticket_email_attempts = attempts;
    p.ticket_sent_at = now;
    p.ticket_email_status = newStatus;
    if (result.success) {
      p.ticket_provider_message_id = result.messageId;
    } else {
      p.ticket_last_error = result.error;
    }

    return {
      success: result.success,
      status: newStatus,
      error: result.error
    };
  }

  static async dispatchPendingEmails(eventId: string) {
    const event = await this.getEventById(eventId);
    if (!event) throw new Error('Event not found');

    const supabase = getSupabase();
    const allParticipants = await this.getParticipants(eventId);

    const pending = allParticipants.filter(
      p => p.registration_status === 'confirmed' &&
      p.ticket_email_status !== 'delivered' &&
      p.ticket_email_status !== 'accepted'
    );

    let sent = 0;
    let failed = 0;

    for (let i = 0; i < pending.length; i++) {
      const p = pending[i];
      const now = new Date().toISOString();
      try {
        // Deterministic token matching PDF download & QR scanner verification
        const rawToken = p.qr_token_raw || generateTicketToken(eventId, p.registration_id);
        const tokenHash = p.qr_token_hash || hashTicketToken(rawToken);
        const issuedAt = p.qr_token_issued_at || now;

        const pdfBuffer = await generateTicketPdf({
          eventName: event.name,
          eventDate: event.event_date,
          venue: event.venue,
          participantName: p.name,
          registrationId: p.registration_id,
          email: p.email,
          college: p.college,
          token: rawToken
        });

        const result = await sendTicketEmail({
          toEmail: p.email,
          participantName: p.name,
          eventName: event.name,
          eventDate: event.event_date,
          venue: event.venue,
          pdfBuffer,
          registrationId: p.registration_id
        });

        const attempts = (p.ticket_email_attempts || 0) + 1;
        const newStatus = result.success ? 'accepted' : 'failed';

        // Persist delivery status in Supabase
        if (supabase) {
          await supabase
            .from('participants')
            .update({
              qr_token_hash: tokenHash,
              qr_token_issued_at: issuedAt,
              ticket_email_attempts: attempts,
              ticket_sent_at: now,
              ticket_email_status: newStatus,
              ticket_provider_message_id: result.success ? result.messageId : p.ticket_provider_message_id,
              ticket_last_error: result.success ? null : (result.error || 'Email send failed'),
              updated_at: now
            })
            .eq('id', p.id);
        }

        // Sync in-memory record if present
        p.qr_token_raw = rawToken;
        p.qr_token_hash = tokenHash;
        p.qr_token_issued_at = issuedAt;
        p.ticket_email_attempts = attempts;
        p.ticket_sent_at = now;
        p.ticket_email_status = newStatus;
        if (result.success) {
          p.ticket_provider_message_id = result.messageId;
          sent++;
        } else {
          p.ticket_last_error = result.error;
          failed++;
        }
      } catch (err: any) {
        const attempts = (p.ticket_email_attempts || 0) + 1;
        if (supabase) {
          await supabase
            .from('participants')
            .update({
              ticket_email_attempts: attempts,
              ticket_email_status: 'failed',
              ticket_last_error: err.message,
              updated_at: now
            })
            .eq('id', p.id);
        }
        p.ticket_email_attempts = attempts;
        p.ticket_email_status = 'failed';
        p.ticket_last_error = err.message;
        failed++;
      }

      // Gentle 300ms pause between emails to respect SMTP burst limits
      if (i < pending.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }

    return { total: pending.length, sent, failed };
  }

  /**
   * Processes Brevo transactional email webhook events (delivered, bounces, invalid_email, blocked, error)
   * and updates participant email status in Supabase & memoryStore.
   */
  static async handleBrevoWebhook(payload: any): Promise<{ processed: number }> {
    const events = Array.isArray(payload) ? payload : [payload];
    const supabase = getSupabase();
    const now = new Date().toISOString();
    let processed = 0;

    for (const evt of events) {
      if (!evt || typeof evt !== 'object') continue;
      const eventType = String(evt.event || '').toLowerCase();
      const rawEmail = evt.email ? String(evt.email).trim().toLowerCase() : '';
      const rawMsgId = evt['message-id'] ? String(evt['message-id']).trim() : '';
      const reason = evt.reason ? String(evt.reason).trim() : '';

      let targetStatus: 'delivered' | 'failed' | null = null;
      let errorDetail: string | null = null;

      if (eventType === 'delivered') {
        targetStatus = 'delivered';
        errorDetail = null;
      } else if (
        eventType === 'hard_bounce' ||
        eventType === 'soft_bounce' ||
        eventType === 'invalid_email' ||
        eventType === 'blocked' ||
        eventType === 'error' ||
        eventType === 'spam'
      ) {
        targetStatus = 'failed';
        const label = eventType.replace(/_/g, ' ');
        errorDetail = reason ? `${label}: ${reason}` : `Delivery failed (${label})`;
      } else {
        continue;
      }

      if (supabase) {
        let matchedId: string | null = null;

        // 1. Try matching by provider message-id (with or without angle brackets)
        if (rawMsgId) {
          const cleanId = rawMsgId.replace(/^<|>$/g, '');
          const { data: byMsg } = await supabase
            .from('participants')
            .select('id')
            .or(`ticket_provider_message_id.eq.${rawMsgId},ticket_provider_message_id.eq.<${cleanId}>,ticket_provider_message_id.eq.${cleanId}`)
            .limit(1)
            .maybeSingle();
          if (byMsg) matchedId = byMsg.id;
        }

        // 2. Fallback: match most recently emailed participant with this email address
        if (!matchedId && rawEmail) {
          const { data: byEmail } = await supabase
            .from('participants')
            .select('id')
            .eq('email', rawEmail)
            .order('ticket_sent_at', { ascending: false, nullsFirst: false })
            .limit(1)
            .maybeSingle();
          if (byEmail) matchedId = byEmail.id;
        }

        if (matchedId) {
          await supabase
            .from('participants')
            .update({
              ticket_email_status: targetStatus,
              ticket_last_error: errorDetail,
              updated_at: now
            })
            .eq('id', matchedId);
          processed++;
        }
      }

      // Also sync in-memory store if present
      const memMatch = memoryStore.participants.find(p => {
        if (rawMsgId && p.ticket_provider_message_id) {
          const a = p.ticket_provider_message_id.replace(/^<|>$/g, '');
          const b = rawMsgId.replace(/^<|>$/g, '');
          if (a === b) return true;
        }
        return rawEmail && p.email.toLowerCase() === rawEmail;
      });
      if (memMatch) {
        memMatch.ticket_email_status = targetStatus;
        memMatch.ticket_last_error = errorDetail || undefined;
        memMatch.updated_at = now;
        if (!supabase) processed++;
      }
    }

    return { processed };
  }

  /**
   * ATOMIC CHECK-IN
   * Executes atomic conditional verification & check-in
   */
  static async atomicCheckin(eventId: string, rawToken: string, volunteerId: string, volunteerName: string = 'Gate Volunteer') {
    const tokenHash = hashTicketToken(rawToken);
    const now = new Date().toISOString();

    const event = await this.getEventById(eventId);
    if (!event) {
      return { success: false, code: 'EVENT_NOT_FOUND', message: 'Event not found' };
    }

    if (event.checkin_closes_at) {
      return {
        success: false,
        code: 'EVENT_ENDED',
        message: 'This event has ended. Gate verification has concluded.'
      };
    }

    if (!event.is_active) {
      const log: CheckinLogRecord = {
        id: `log-${Date.now()}`,
        event_id: eventId,
        volunteer_id: volunteerId,
        volunteer_name: volunteerName,
        result: 'EVENT_CLOSED',
        method: 'qr',
        scanned_at: now,
      };
      memoryStore.logs.unshift(log);
      return {
        success: false,
        code: 'ENTRY_CLOSED',
        message: 'Gate entry has been closed (Seats filled / paused by administrator).'
      };
    }

    // Try Supabase RPC first if configured
    const supabase = getSupabase();
    if (supabase) {
      // Backend Security Check: Verify volunteer is active in database
      if (volunteerId && volunteerId !== '193b0095-bdff-4759-adcb-22ead6140a05') {
        const { data: staffMember } = await supabase
          .from('event_staff')
          .select('is_active, role')
          .eq('event_id', eventId)
          .or(`user_id.eq.${volunteerId},id.eq.${volunteerId}`)
          .maybeSingle();

        if (staffMember && staffMember.role === 'volunteer' && !staffMember.is_active) {
          return {
            success: false,
            code: 'VOLUNTEER_TERMINATED',
            message: 'Access Denied: Your volunteer gate access has been terminated by an administrator.'
          };
        }
      }

      const { data, error } = await supabase.rpc('atomic_qr_checkin', {
        p_event_id: eventId,
        p_token_hash: tokenHash,
        p_volunteer_id: volunteerId
      });
      if (!error && data) return data;
    }

    // Memory Store Atomic Check
    const participant = memoryStore.participants.find(p => p.qr_token_hash === tokenHash);

    if (!participant) {
      const log: CheckinLogRecord = {
        id: `log-${Date.now()}`,
        event_id: eventId,
        volunteer_id: volunteerId,
        volunteer_name: volunteerName,
        result: 'INVALID_TICKET',
        method: 'qr',
        scanned_at: now,
        metadata: { tokenPrefix: rawToken.substring(0, 6) }
      };
      memoryStore.logs.unshift(log);
      return { success: false, code: 'INVALID_TICKET', message: 'Invalid or unknown QR ticket' };
    }

    if (participant.event_id !== eventId) {
      const log: CheckinLogRecord = {
        id: `log-${Date.now()}`,
        event_id: eventId,
        participant_id: participant.id,
        participant_name: participant.name,
        registration_id: participant.registration_id,
        volunteer_id: volunteerId,
        volunteer_name: volunteerName,
        result: 'WRONG_EVENT',
        method: 'qr',
        scanned_at: now
      };
      memoryStore.logs.unshift(log);
      return { success: false, code: 'WRONG_EVENT', message: 'This ticket belongs to another event' };
    }

    if (participant.qr_token_revoked_at) {
      const log: CheckinLogRecord = {
        id: `log-${Date.now()}`,
        event_id: eventId,
        participant_id: participant.id,
        participant_name: participant.name,
        registration_id: participant.registration_id,
        volunteer_id: volunteerId,
        volunteer_name: volunteerName,
        result: 'REVOKED_TICKET',
        method: 'qr',
        scanned_at: now
      };
      memoryStore.logs.unshift(log);
      return { success: false, code: 'REVOKED_TICKET', message: 'This ticket was revoked or reissued' };
    }

    if (participant.registration_status !== 'confirmed') {
      const log: CheckinLogRecord = {
        id: `log-${Date.now()}`,
        event_id: eventId,
        participant_id: participant.id,
        participant_name: participant.name,
        registration_id: participant.registration_id,
        volunteer_id: volunteerId,
        volunteer_name: volunteerName,
        result: 'CANCELLED_REGISTRATION',
        method: 'qr',
        scanned_at: now
      };
      memoryStore.logs.unshift(log);
      return { success: false, code: 'CANCELLED_REGISTRATION', message: 'Participant registration is cancelled or unconfirmed' };
    }

    // DUPLICATE CHECK-IN PREVENTED HERE
    if (participant.checked_in_at) {
      const log: CheckinLogRecord = {
        id: `log-${Date.now()}`,
        event_id: eventId,
        participant_id: participant.id,
        participant_name: participant.name,
        registration_id: participant.registration_id,
        volunteer_id: volunteerId,
        volunteer_name: volunteerName,
        result: 'ALREADY_CHECKED_IN',
        method: 'qr',
        scanned_at: now
      };
      memoryStore.logs.unshift(log);
      return { 
        success: false, 
        code: 'ALREADY_CHECKED_IN', 
        message: 'Warning: Participant is ALREADY checked in!',
        participant: {
          name: participant.name,
          registration_id: participant.registration_id,
          checked_in_at: participant.checked_in_at,
          college: participant.college
        }
      };
    }

    // SUCCESSFUL ATOMIC FIRST CHECK-IN
    participant.checked_in_at = now;
    participant.checked_in_by = volunteerId;
    participant.updated_at = now;

    const successLog: CheckinLogRecord = {
      id: `log-${Date.now()}`,
      event_id: eventId,
      participant_id: participant.id,
      participant_name: participant.name,
      registration_id: participant.registration_id,
      volunteer_id: volunteerId,
      volunteer_name: volunteerName,
      result: 'SUCCESS',
      method: 'qr',
      scanned_at: now
    };
    memoryStore.logs.unshift(successLog);

    return {
      success: true,
      code: 'SUCCESS',
      message: 'Verified! Check-in successful.',
      participant: {
        id: participant.id,
        name: participant.name,
        registration_id: participant.registration_id,
        college: participant.college,
        checked_in_at: now
      }
    };
  }

  /**
   * Manual Check-in Override
   */
  static async manualCheckin(eventId: string, participantId: string, volunteerId: string, reason: string, volunteerName = 'Gate Volunteer') {
    const now = new Date().toISOString();

    const event = await this.getEventById(eventId);
    if (!event) {
      return { success: false, code: 'EVENT_NOT_FOUND', message: 'Event not found' };
    }
    if (event.checkin_closes_at) {
      return {
        success: false,
        code: 'EVENT_ENDED',
        message: 'This event has ended. Gate verification has concluded.'
      };
    }
    if (!event.is_active) {
      return {
        success: false,
        code: 'ENTRY_CLOSED',
        message: 'Gate entry has been closed (Seats filled / paused by administrator).'
      };
    }

    // Verify volunteer status in database
    const supabase = getSupabase();
    if (supabase && volunteerId && volunteerId !== '193b0095-bdff-4759-adcb-22ead6140a05') {
      const { data: staffMember } = await supabase
        .from('event_staff')
        .select('is_active, role')
        .eq('event_id', eventId)
        .or(`user_id.eq.${volunteerId},id.eq.${volunteerId}`)
        .maybeSingle();

      if (staffMember && staffMember.role === 'volunteer' && !staffMember.is_active) {
        return {
          success: false,
          code: 'VOLUNTEER_TERMINATED',
          message: 'Access Denied: Your volunteer gate access has been terminated by an administrator.'
        };
      }
    }
    if (supabase) {
      const { data: dbParticipant, error: fetchErr } = await supabase
        .from('participants')
        .select('*')
        .eq('id', participantId)
        .eq('event_id', eventId)
        .maybeSingle();

      if (fetchErr) {
        return { success: false, code: 'DB_ERROR', message: fetchErr.message };
      }

      if (!dbParticipant) {
        return { success: false, code: 'NOT_FOUND', message: 'Participant not found' };
      }

      if (dbParticipant.checked_in_at) {
        await supabase.from('checkin_logs').insert({
          event_id: eventId,
          participant_id: dbParticipant.id,
          volunteer_id: volunteerId,
          result: 'ALREADY_CHECKED_IN',
          method: 'manual',
          scanned_at: now,
          reason
        });

        return {
          success: false,
          code: 'ALREADY_CHECKED_IN',
          message: 'Participant already checked in',
          participant: {
            id: dbParticipant.id,
            name: dbParticipant.name,
            registration_id: dbParticipant.registration_id,
            college: dbParticipant.college,
            checked_in_at: dbParticipant.checked_in_at
          }
        };
      }

      // Atomic conditional update in Supabase
      const { data: updatedParticipant, error: updateErr } = await supabase
        .from('participants')
        .update({
          checked_in_at: now,
          checked_in_by: volunteerId,
          updated_at: now
        })
        .eq('id', dbParticipant.id)
        .is('checked_in_at', null)
        .select()
        .maybeSingle();

      if (updateErr) {
        return { success: false, code: 'DB_ERROR', message: updateErr.message };
      }

      if (!updatedParticipant) {
        return {
          success: false,
          code: 'ALREADY_CHECKED_IN',
          message: 'Participant already checked in',
          participant: {
            id: dbParticipant.id,
            name: dbParticipant.name,
            registration_id: dbParticipant.registration_id,
            college: dbParticipant.college,
            checked_in_at: now
          }
        };
      }

      await supabase.from('checkin_logs').insert({
        event_id: eventId,
        participant_id: updatedParticipant.id,
        volunteer_id: volunteerId,
        result: 'SUCCESS',
        method: 'manual',
        scanned_at: now,
        reason
      });

      // Sync memoryStore if present
      const memMatch = memoryStore.participants.find(p => p.id === participantId && p.event_id === eventId);
      if (memMatch) {
        memMatch.checked_in_at = now;
        memMatch.checked_in_by = volunteerId;
        memMatch.updated_at = now;
      }

      return {
        success: true,
        code: 'SUCCESS',
        message: 'Manual check-in completed',
        participant: {
          id: updatedParticipant.id,
          name: updatedParticipant.name,
          registration_id: updatedParticipant.registration_id,
          college: updatedParticipant.college,
          checked_in_at: now
        }
      };
    }

    const participant = memoryStore.participants.find(p => p.id === participantId && p.event_id === eventId);

    if (!participant) {
      return { success: false, code: 'NOT_FOUND', message: 'Participant not found' };
    }

    if (participant.checked_in_at) {
      return {
        success: false,
        code: 'ALREADY_CHECKED_IN',
        message: 'Participant already checked in',
        participant: {
          name: participant.name,
          registration_id: participant.registration_id,
          checked_in_at: participant.checked_in_at
        }
      };
    }

    participant.checked_in_at = now;
    participant.checked_in_by = volunteerId;
    participant.updated_at = now;

    const log: CheckinLogRecord = {
      id: `log-${Date.now()}`,
      event_id: eventId,
      participant_id: participant.id,
      participant_name: participant.name,
      registration_id: participant.registration_id,
      volunteer_id: volunteerId,
      volunteer_name: volunteerName,
      result: 'SUCCESS',
      method: 'manual',
      scanned_at: now,
      reason
    };
    memoryStore.logs.unshift(log);

    return {
      success: true,
      code: 'SUCCESS',
      message: 'Manual check-in completed',
      participant: {
        id: participant.id,
        name: participant.name,
        registration_id: participant.registration_id,
        checked_in_at: now
      }
    };
  }

  /**
   * Retrieves Summary Stats for Admin Dashboard
   */
  static async getAttendanceStats(eventId: string) {
    const supabase = getSupabase();
    if (supabase) {
      const { data: dbParticipants } = await supabase.from('participants').select('*').eq('event_id', eventId);
      if (dbParticipants) {
        const totalRegistered = dbParticipants.length;
        const checkedIn = dbParticipants.filter(p => !!p.checked_in_at).length;
        const remaining = totalRegistered - checkedIn;
        const attendancePercentage = totalRegistered > 0 ? Math.round((checkedIn / totalRegistered) * 100) : 0;

        const emailsAccepted = dbParticipants.filter(p => p.ticket_email_status === 'accepted' || p.ticket_email_status === 'delivered').length;
        const emailsPending = dbParticipants.filter(p => p.ticket_email_status === 'pending').length;
        const emailsFailed = dbParticipants.filter(p => p.ticket_email_status === 'failed').length;

        return {
          totalRegistered,
          checkedIn,
          remaining,
          attendancePercentage,
          emailStats: {
            accepted: emailsAccepted,
            pending: emailsPending,
            failed: emailsFailed
          }
        };
      }
    }

    const participants = memoryStore.participants.filter(p => p.event_id === eventId);
    const totalRegistered = participants.length;
    const checkedIn = participants.filter(p => !!p.checked_in_at).length;
    const remaining = totalRegistered - checkedIn;
    const attendancePercentage = totalRegistered > 0 ? Math.round((checkedIn / totalRegistered) * 100) : 0;

    const emailsAccepted = participants.filter(p => p.ticket_email_status === 'accepted' || p.ticket_email_status === 'delivered').length;
    const emailsPending = participants.filter(p => p.ticket_email_status === 'pending').length;
    const emailsFailed = participants.filter(p => p.ticket_email_status === 'failed').length;

    return {
      totalRegistered,
      checkedIn,
      remaining,
      attendancePercentage,
      emailStats: {
        accepted: emailsAccepted,
        pending: emailsPending,
        failed: emailsFailed
      }
    };
  }

  static async getLogs(eventId: string): Promise<CheckinLogRecord[]> {
    const supabase = getSupabase();
    let rawLogs: any[] = [];

    if (supabase) {
      const { data, error } = await supabase
        .from('checkin_logs')
        .select('*')
        .eq('event_id', eventId)
        .order('scanned_at', { ascending: false })
        .limit(50);
      if (!error && data && data.length > 0) {
        rawLogs = data;
      }
    }

    if (rawLogs.length === 0) {
      rawLogs = memoryStore.logs.filter(l => l.event_id === eventId);
    }

    if (rawLogs.length === 0) {
      return [];
    }

    // Extract unique non-null participant_ids and volunteer_ids
    const participantIds = Array.from(new Set(rawLogs.map(l => l.participant_id).filter(Boolean)));
    const volunteerIds = Array.from(new Set(rawLogs.map(l => l.volunteer_id).filter(Boolean)));

    const participantMap = new Map<string, { name: string; registration_id: string }>();
    const staffMap = new Map<string, { name: string; role: string }>();

    // 1. Resolve participants from Supabase if connected
    if (supabase && participantIds.length > 0) {
      try {
        const { data: dbParticipants } = await supabase
          .from('participants')
          .select('id, name, registration_id')
          .in('id', participantIds);
        if (dbParticipants) {
          for (const p of dbParticipants) {
            participantMap.set(p.id, { name: p.name, registration_id: p.registration_id });
          }
        }
      } catch (err: any) {
        console.warn('Could not enrich participants in getLogs:', err.message);
      }
    }

    // Also supplement with in-memory participants
    for (const p of memoryStore.participants) {
      if (!participantMap.has(p.id)) {
        participantMap.set(p.id, { name: p.name, registration_id: p.registration_id });
      }
    }

    // 2. Resolve staff/volunteers from Supabase if connected
    if (supabase && volunteerIds.length > 0) {
      try {
        const { data: dbStaff } = await supabase
          .from('event_staff')
          .select('user_id, id, name, role')
          .in('user_id', volunteerIds);
        if (dbStaff) {
          for (const s of dbStaff) {
            if (s.user_id) staffMap.set(s.user_id, { name: s.name, role: s.role });
            if (s.id) staffMap.set(s.id, { name: s.name, role: s.role });
          }
        }
      } catch (err: any) {
        console.warn('Could not enrich staff in getLogs:', err.message);
      }
    }

    // Also supplement with in-memory staff
    for (const s of memoryStore.staff) {
      if (s.user_id && !staffMap.has(s.user_id)) {
        staffMap.set(s.user_id, { name: s.name, role: s.role });
      }
      if (s.id && !staffMap.has(s.id)) {
        staffMap.set(s.id, { name: s.name, role: s.role });
      }
    }

    return rawLogs.map(log => {
      const p = log.participant_id ? participantMap.get(log.participant_id) : null;
      const s = log.volunteer_id ? staffMap.get(log.volunteer_id) : null;

      let participantName: string;
      let registrationId: string | undefined = undefined;

      if (p) {
        participantName = p.name;
        registrationId = p.registration_id;
      } else if (log.result === 'INVALID_TICKET' || !log.participant_id) {
        participantName = 'Anonymous Scan';
      } else {
        participantName = log.participant_name && log.participant_name !== 'Anonymous Scan'
          ? log.participant_name
          : 'Anonymous Scan';
        registrationId = log.registration_id;
      }

      let volunteerName: string;
      if (s) {
        const roleLabel = s.role === 'admin' ? 'Admin' : 'Volunteer';
        volunteerName = `${s.name} (${roleLabel})`;
      } else if (log.volunteer_id === '193b0095-bdff-4759-adcb-22ead6140a05') {
        volunteerName = 'Tech Head (Admin)';
      } else if (log.volunteer_name) {
        volunteerName = log.volunteer_name;
      } else {
        volunteerName = 'Volunteer';
      }

      return {
        ...log,
        participant_name: participantName,
        registration_id: registrationId,
        volunteer_name: volunteerName
      };
    });
  }

  /**
   * Volunteer & Staff Management
   */
  static async getVolunteers(eventId: string) {
    const supabase = getSupabase();
    if (supabase) {
      const { data, error } = await supabase
        .from('event_staff')
        .select('*')
        .eq('event_id', eventId)
        .order('created_at', { ascending: false });
      if (!error && data) return data;
    }
    return memoryStore.staff.filter(s => s.event_id === eventId);
  }

  static async createVolunteer(eventId: string, details: { name: string; email: string; password?: string }) {
    const emailClean = details.email.toLowerCase().trim();
    const nameClean = details.name.trim();

    if (!details.password || details.password.length < 6) {
      throw new Error('A password of at least 6 characters is required to create a volunteer account in Supabase Auth.');
    }

    const supabase = getSupabase();
    let authUserId: string | null = null;

    if (supabase) {
      // 1. Create user in Supabase Auth (auth.users)
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: emailClean,
        password: details.password,
        email_confirm: true,
        user_metadata: { full_name: nameClean }
      });

      if (authData?.user) {
        authUserId = authData.user.id;
      } else if (authError) {
        // If user already exists in auth.users, fetch their ID
        if (authError.message.toLowerCase().includes('already') || authError.status === 422) {
          const { data: listData } = await supabase.auth.admin.listUsers();
          const existingUser = listData?.users.find(u => u.email?.toLowerCase() === emailClean);
          if (existingUser) {
            authUserId = existingUser.id;
          } else {
            throw new Error(`Supabase Auth error: ${authError.message}`);
          }
        } else {
          throw new Error(`Failed to create user in Supabase Auth: ${authError.message}`);
        }
      }

      if (!authUserId) {
        throw new Error('Could not obtain user ID from Supabase Auth.');
      }

      // 2. Insert or update in event_staff table
      const { error: staffError } = await supabase.from('event_staff').upsert({
        event_id: eventId,
        user_id: authUserId,
        email: emailClean,
        name: nameClean,
        role: 'volunteer',
        is_active: true
      }, { onConflict: 'event_id,user_id' });

      if (staffError) {
        console.warn('Could not insert into event_staff table:', staffError.message);
      }
    } else {
      authUserId = `usr-${Date.now()}`;
    }

    // Also persist in local memory store for instant UI response
    const existingIndex = memoryStore.staff.findIndex(s => s.event_id === eventId && s.email.toLowerCase() === emailClean);
    const staffRecord = {
      id: `staff-${Date.now()}`,
      event_id: eventId,
      user_id: authUserId,
      email: emailClean,
      name: nameClean,
      role: 'volunteer' as const,
      is_active: true
    };

    if (existingIndex >= 0) {
      memoryStore.staff[existingIndex] = staffRecord;
    } else {
      memoryStore.staff.push(staffRecord);
    }

    return staffRecord;
  }

  /**
   * Terminate or reactivate a volunteer
   * Validates in backend against Supabase database
   */
  static async updateVolunteerStatus(eventId: string, staffId: string, isActive: boolean) {
    const supabase = getSupabase();
    if (supabase) {
      // 1. Verify target staff member exists in DB
      const { data: currentStaff, error: fetchErr } = await supabase
        .from('event_staff')
        .select('*')
        .eq('event_id', eventId)
        .or(`id.eq.${staffId},user_id.eq.${staffId}`)
        .maybeSingle();

      if (fetchErr) {
        throw new Error('Database lookup error: ' + fetchErr.message);
      }
      if (!currentStaff) {
        throw new Error('Volunteer not found in database for this event');
      }

      // Root admin / Admin protection
      if (currentStaff.role === 'admin' && !isActive) {
        throw new Error('Security violation: Cannot terminate an administrator account.');
      }

      // 2. Update status in database
      const { data: updated, error: updateErr } = await supabase
        .from('event_staff')
        .update({ is_active: isActive })
        .eq('event_id', eventId)
        .or(`id.eq.${staffId},user_id.eq.${staffId}`)
        .select()
        .single();

      if (updateErr) {
        throw new Error('Failed to update volunteer status in database: ' + updateErr.message);
      }

      // 3. Update memory store for instant local sync
      const memIndex = memoryStore.staff.findIndex(
        s => s.event_id === eventId && (s.id === staffId || s.user_id === staffId)
      );
      if (memIndex >= 0) {
        memoryStore.staff[memIndex].is_active = isActive;
      }

      return updated;
    }

    // Memory store fallback
    const memStaff = memoryStore.staff.find(
      s => s.event_id === eventId && (s.id === staffId || s.user_id === staffId)
    );
    if (!memStaff) throw new Error('Staff member not found');
    if (memStaff.role === 'admin' && !isActive) throw new Error('Cannot terminate an administrator');
    memStaff.is_active = isActive;
    return memStaff;
  }
}
