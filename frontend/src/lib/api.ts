import { supabase } from './supabase';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

export interface Participant {
  id: string;
  event_id: string;
  registration_id: string;
  name: string;
  email: string;
  phone?: string;
  college?: string;
  registration_status: 'confirmed' | 'cancelled' | 'pending';
  qr_token_hash?: string;
  checked_in_at?: string;
  checked_in_by?: string;
  ticket_email_status: 'pending' | 'queued' | 'sending' | 'accepted' | 'delivered' | 'bounced' | 'failed';
  ticket_sent_at?: string;
  ticket_last_error?: string;
}

export interface EventDetails {
  id: string;
  name: string;
  event_date: string;
  venue: string;
  is_active: boolean;
  checkin_closes_at?: string | null;
}

export interface CheckinResult {
  success: boolean;
  code: string;
  message: string;
  participant?: {
    id?: string;
    name: string;
    registration_id: string;
    college?: string;
    checked_in_at: string;
  };
}

export interface AttendanceStats {
  totalRegistered: number;
  checkedIn: number;
  remaining: number;
  attendancePercentage: number;
  emailStats: {
    accepted: number;
    pending: number;
    failed: number;
  };
}

export interface CheckinLog {
  id: string;
  event_id: string;
  participant_name?: string;
  registration_id?: string;
  volunteer_name?: string;
  result: string;
  method: 'qr' | 'manual';
  scanned_at: string;
  reason?: string;
}

export interface VolunteerStaff {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: 'admin' | 'volunteer';
  is_active: boolean;
  created_at?: string;
  scan_count?: number;
}

/**
 * Attaches verified Supabase session Bearer token to all backend requests
 */
async function getAuthHeaders(): Promise<HeadersInit> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };

  if (supabase) {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      headers['Authorization'] = `Bearer ${session.access_token}`;
      return headers;
    }
  }

  // Fallback demo token
  const saved = localStorage.getItem('entry_engine_user');
  if (saved) {
    try {
      const u = JSON.parse(saved);
      if (u.role) {
        headers['x-demo-role'] = u.role;
      }
    } catch (e) {}
  }

  return headers;
}

export const api = {
  async getEvents(): Promise<EventDetails[]> {
    const res = await fetch(`${API_BASE_URL}/api/events`);
    const data = await res.json();
    return data.data || [];
  },

  async createEvent(eventData: { name: string; event_date: string; venue: string; is_active?: boolean }): Promise<{ success: boolean; data?: EventDetails; error?: string }> {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events`, {
      method: 'POST',
      headers,
      body: JSON.stringify(eventData)
    });
    return res.json();
  },

  async updateEventStatus(
    eventId: string,
    params: { is_active?: boolean; is_ended?: boolean; action?: 'open' | 'close' | 'end' } | boolean
  ): Promise<{ success: boolean; data?: EventDetails; error?: string }> {
    const headers = await getAuthHeaders();
    const payload = typeof params === 'boolean' ? { is_active: params } : params;
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload)
    });
    return res.json();
  },

  async getParticipants(eventId: string, search?: string): Promise<Participant[]> {
    const url = new URL(`${API_BASE_URL}/api/events/${eventId}/participants`);
    if (search) url.searchParams.set('search', search);
    const res = await fetch(url.toString());
    const data = await res.json();
    return data.data || [];
  },

  async registerParticipant(
    eventId: string,
    participant: { name: string; email: string; phone?: string; college?: string; registration_id?: string }
  ): Promise<{ success: boolean; data?: Participant; pdf_url?: string; error?: string }> {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/participants`, {
      method: 'POST',
      headers,
      body: JSON.stringify(participant)
    });
    return res.json();
  },

  async importParticipants(eventId: string, participants: any[]) {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/participants/import`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ participants })
    });
    return res.json();
  },

  async generateTickets(eventId: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/tickets/generate`, {
      method: 'POST',
      headers
    });
    return res.json();
  },

  async dispatchEmails(eventId: string) {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/tickets/dispatch`, {
      method: 'POST',
      headers
    });
    return res.json();
  },

  async retryParticipantEmail(eventId: string, participantId: string): Promise<{ success: boolean; error?: string }> {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/participants/${participantId}/retry-email`, {
      method: 'POST',
      headers
    });
    return res.json();
  },

  async scanQR(eventId: string, token: string, volunteerName: string = 'Gate Volunteer 1'): Promise<CheckinResult> {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/check-ins/qr`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ token, volunteerName })
    });
    return res.json();
  },

  async manualCheckin(eventId: string, participantId: string, reason: string, volunteerName = 'Gate Volunteer 1'): Promise<CheckinResult> {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/check-ins/manual`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ participantId, reason, volunteerName })
    });
    return res.json();
  },

  async getVolunteers(eventId: string): Promise<VolunteerStaff[]> {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/volunteers`, { headers });
    const data = await res.json();
    return data.data || [];
  },

  async getMe(): Promise<{ success: boolean; user?: { id: string; email: string; role: 'admin' | 'volunteer'; isActive: boolean; eventId?: string } }> {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/auth/me`, { headers });
    return res.json();
  },

  async createVolunteer(eventId: string, volunteer: { name: string; email: string; password?: string }) {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/volunteers`, {
      method: 'POST',
      headers,
      body: JSON.stringify(volunteer)
    });
    return res.json();
  },

  async updateVolunteerStatus(eventId: string, volunteerId: string, isActive: boolean): Promise<{ success: boolean; data?: VolunteerStaff; error?: string }> {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/volunteers/${volunteerId}/status`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ is_active: isActive })
    });
    return res.json();
  },

  async getStats(eventId: string): Promise<AttendanceStats> {
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/attendance/summary`);
    const data = await res.json();
    return data.data;
  },

  async getLogs(eventId: string): Promise<CheckinLog[]> {
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/logs`);
    const data = await res.json();
    return data.data || [];
  },

  getPdfUrl(eventId: string, participantId: string): string {
    return `${API_BASE_URL}/api/events/${eventId}/tickets/${participantId}/pdf`;
  }
};
