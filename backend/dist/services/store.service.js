"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StoreService = void 0;
const supabase_js_1 = require("../config/supabase.js");
const crypto_js_1 = require("../utils/crypto.js");
const pdf_service_js_1 = require("./pdf.service.js");
const email_service_js_1 = require("./email.service.js");
// In-Memory fallback store with seeded sample event for instantaneous testing
const memoryStore = {
    events: [
        {
            id: 'event-niet-summit-2026',
            name: 'NIET E-CELL Startup Summit & Hackathon 2026',
            event_date: 'Saturday, Dec 5, 2026 • 09:30 AM IST',
            venue: 'Main Auditorium, NIET Campus, Greater Noida',
            is_active: true,
            created_at: new Date().toISOString(),
        }
    ],
    participants: [
        {
            id: 'p-001',
            event_id: 'event-niet-summit-2026',
            registration_id: 'ECELL-2026-001',
            name: 'Aarav Sharma',
            email: 'aarav.sharma@example.com',
            phone: '+91 98765 43210',
            college: 'NIET Greater Noida',
            registration_status: 'confirmed',
            qr_token_hash: (0, crypto_js_1.hashTicketToken)('demo-token-aarav-2026'),
            qr_token_issued_at: new Date().toISOString(),
            ticket_email_status: 'accepted',
            ticket_sent_at: new Date().toISOString(),
            ticket_email_attempts: 1,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        },
        {
            id: 'p-002',
            event_id: 'event-niet-summit-2026',
            registration_id: 'ECELL-2026-002',
            name: 'Ananya Verma',
            email: 'ananya.verma@example.com',
            phone: '+91 98765 12345',
            college: 'IIT Delhi',
            registration_status: 'confirmed',
            qr_token_hash: (0, crypto_js_1.hashTicketToken)('demo-token-ananya-2026'),
            qr_token_issued_at: new Date().toISOString(),
            ticket_email_status: 'accepted',
            ticket_sent_at: new Date().toISOString(),
            ticket_email_attempts: 1,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        },
        {
            id: 'p-003',
            event_id: 'event-niet-summit-2026',
            registration_id: 'ECELL-2026-003',
            name: 'Rohan Gupta',
            email: 'rohan.gupta@example.com',
            phone: '+91 99887 76655',
            college: 'NIET Greater Noida',
            registration_status: 'confirmed',
            qr_token_hash: (0, crypto_js_1.hashTicketToken)('demo-token-rohan-2026'),
            qr_token_issued_at: new Date().toISOString(),
            ticket_email_status: 'pending',
            ticket_email_attempts: 0,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        }
    ],
    logs: [],
    staff: [
        {
            id: 'staff-admin-1',
            event_id: 'event-niet-summit-2026',
            user_id: 'admin-user-01',
            email: 'admin@ecellniet.com',
            name: 'Lead Organizer',
            role: 'admin',
            is_active: true
        },
        {
            id: 'staff-vol-1',
            event_id: 'event-niet-summit-2026',
            user_id: 'vol-user-01',
            email: 'gate1@ecellniet.com',
            name: 'Gate Volunteer 1',
            role: 'volunteer',
            is_active: true
        }
    ]
};
class StoreService {
    /**
     * Retrieves active events or default event
     */
    static async getEvents() {
        const supabase = (0, supabase_js_1.getSupabase)();
        if (supabase) {
            const { data, error } = await supabase.from('events').select('*').order('created_at', { ascending: false });
            if (!error && data)
                return data;
        }
        return memoryStore.events;
    }
    static async getEventById(eventId) {
        const supabase = (0, supabase_js_1.getSupabase)();
        if (supabase) {
            const { data } = await supabase.from('events').select('*').eq('id', eventId).single();
            if (data)
                return data;
        }
        return memoryStore.events.find(e => e.id === eventId) || null;
    }
    /**
     * Retrieves participants for an event
     */
    static async getParticipants(eventId, search) {
        const supabase = (0, supabase_js_1.getSupabase)();
        if (supabase) {
            let query = supabase.from('participants').select('*').eq('event_id', eventId).order('created_at', { ascending: false });
            if (search) {
                query = query.or(`name.ilike.%${search}%,registration_id.ilike.%${search}%,email.ilike.%${search}%`);
            }
            const { data } = await query;
            if (data)
                return data;
        }
        let results = memoryStore.participants.filter(p => p.event_id === eventId);
        if (search) {
            const q = search.toLowerCase();
            results = results.filter(p => p.name.toLowerCase().includes(q) ||
                p.registration_id.toLowerCase().includes(q) ||
                p.email.toLowerCase().includes(q));
        }
        return results;
    }
    /**
     * Imports or creates participants with strict validation
     */
    static async importParticipants(eventId, records) {
        const existing = await this.getParticipants(eventId);
        const existingRegMap = new Set(existing.map(p => p.registration_id.toLowerCase()));
        const validRows = [];
        const duplicates = [];
        const invalid = [];
        for (const row of records) {
            if (!row.registration_id || !row.name || !row.email) {
                invalid.push({ row, reason: 'Missing registration_id, name, or email' });
                continue;
            }
            const regIdClean = row.registration_id.trim();
            if (existingRegMap.has(regIdClean.toLowerCase())) {
                duplicates.push(regIdClean);
                continue;
            }
            existingRegMap.add(regIdClean.toLowerCase());
            const rawToken = (0, crypto_js_1.generateTicketToken)();
            const tokenHash = (0, crypto_js_1.hashTicketToken)(rawToken);
            const newParticipant = {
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
            const supabase = (0, supabase_js_1.getSupabase)();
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
    static async generateTicketsForEligible(eventId) {
        const participants = memoryStore.participants.filter(p => p.event_id === eventId && p.registration_status === 'confirmed');
        let generated = 0;
        const tokenPairs = [];
        for (const p of participants) {
            if (!p.qr_token_hash) {
                const rawToken = (0, crypto_js_1.generateTicketToken)();
                p.qr_token_raw = rawToken;
                p.qr_token_hash = (0, crypto_js_1.hashTicketToken)(rawToken);
                p.qr_token_issued_at = new Date().toISOString();
                p.updated_at = new Date().toISOString();
                generated++;
                tokenPairs.push({ registrationId: p.registration_id, rawToken });
            }
            else if (p.qr_token_raw) {
                tokenPairs.push({ registrationId: p.registration_id, rawToken: p.qr_token_raw });
            }
        }
        return { generated, tokenPairs };
    }
    /**
     * Bulk Dispatch Emails with PDF tickets
     */
    static async dispatchPendingEmails(eventId) {
        const event = await this.getEventById(eventId);
        if (!event)
            throw new Error('Event not found');
        const pending = memoryStore.participants.filter(p => p.event_id === eventId &&
            p.registration_status === 'confirmed' &&
            p.ticket_email_status !== 'delivered' &&
            p.ticket_email_status !== 'accepted');
        let sent = 0;
        let failed = 0;
        for (const p of pending) {
            try {
                // Reuse existing token or generate if missing
                let rawToken = p.qr_token_raw || (0, crypto_js_1.generateTicketToken)();
                if (!p.qr_token_hash) {
                    p.qr_token_raw = rawToken;
                    p.qr_token_hash = (0, crypto_js_1.hashTicketToken)(rawToken);
                    p.qr_token_issued_at = new Date().toISOString();
                }
                const pdfBuffer = await (0, pdf_service_js_1.generateTicketPdf)({
                    eventName: event.name,
                    eventDate: event.event_date,
                    venue: event.venue,
                    participantName: p.name,
                    registrationId: p.registration_id,
                    college: p.college,
                    token: rawToken
                });
                const result = await (0, email_service_js_1.sendTicketEmail)({
                    toEmail: p.email,
                    participantName: p.name,
                    eventName: event.name,
                    eventDate: event.event_date,
                    venue: event.venue,
                    pdfBuffer,
                    registrationId: p.registration_id
                });
                p.ticket_email_attempts += 1;
                p.ticket_sent_at = new Date().toISOString();
                if (result.success) {
                    p.ticket_email_status = 'accepted';
                    p.ticket_provider_message_id = result.messageId;
                    sent++;
                }
                else {
                    p.ticket_email_status = 'failed';
                    p.ticket_last_error = result.error;
                    failed++;
                }
            }
            catch (err) {
                p.ticket_email_status = 'failed';
                p.ticket_last_error = err.message;
                failed++;
            }
        }
        return { total: pending.length, sent, failed };
    }
    /**
     * ATOMIC CHECK-IN
     * Executes atomic conditional verification & check-in
     */
    static async atomicCheckin(eventId, rawToken, volunteerId, volunteerName = 'Gate Volunteer') {
        const tokenHash = (0, crypto_js_1.hashTicketToken)(rawToken);
        const now = new Date().toISOString();
        const event = await this.getEventById(eventId);
        if (!event) {
            return { success: false, code: 'EVENT_NOT_FOUND', message: 'Event not found' };
        }
        if (!event.is_active) {
            const log = {
                id: `log-${Date.now()}`,
                event_id: eventId,
                volunteer_id: volunteerId,
                volunteer_name: volunteerName,
                result: 'EVENT_CLOSED',
                method: 'qr',
                scanned_at: now,
            };
            memoryStore.logs.unshift(log);
            return { success: false, code: 'EVENT_CLOSED', message: 'Check-in is currently closed for this event' };
        }
        // Try Supabase RPC first if configured
        const supabase = (0, supabase_js_1.getSupabase)();
        if (supabase) {
            const { data, error } = await supabase.rpc('atomic_qr_checkin', {
                p_event_id: eventId,
                p_token_hash: tokenHash,
                p_volunteer_id: volunteerId
            });
            if (!error && data)
                return data;
        }
        // Memory Store Atomic Check
        const participant = memoryStore.participants.find(p => p.qr_token_hash === tokenHash);
        if (!participant) {
            const log = {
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
            const log = {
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
            const log = {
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
            const log = {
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
            const log = {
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
        const successLog = {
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
    static async manualCheckin(eventId, participantId, volunteerId, reason, volunteerName = 'Gate Volunteer') {
        const now = new Date().toISOString();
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
        const log = {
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
    static async getAttendanceStats(eventId) {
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
    static async getLogs(eventId) {
        return memoryStore.logs.filter(l => l.event_id === eventId);
    }
}
exports.StoreService = StoreService;
