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

export const api = {
  async getEvents(): Promise<EventDetails[]> {
    const res = await fetch(`${API_BASE_URL}/api/events`);
    const data = await res.json();
    return data.data || [];
  },

  async getParticipants(eventId: string, search?: string): Promise<Participant[]> {
    const url = new URL(`${API_BASE_URL}/api/events/${eventId}/participants`);
    if (search) url.searchParams.set('search', search);
    const res = await fetch(url.toString());
    const data = await res.json();
    return data.data || [];
  },

  async importParticipants(eventId: string, participants: any[]) {
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/participants/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participants })
    });
    return res.json();
  },

  async generateTickets(eventId: string) {
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/tickets/generate`, {
      method: 'POST'
    });
    return res.json();
  },

  async dispatchEmails(eventId: string) {
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/tickets/dispatch`, {
      method: 'POST'
    });
    return res.json();
  },

  async scanQR(eventId: string, token: string, volunteerName: string = 'Gate Volunteer 1'): Promise<CheckinResult> {
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/check-ins/qr`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, volunteerName })
    });
    return res.json();
  },

  async manualCheckin(eventId: string, participantId: string, reason: string, volunteerName = 'Gate Volunteer 1'): Promise<CheckinResult> {
    const res = await fetch(`${API_BASE_URL}/api/events/${eventId}/check-ins/manual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ participantId, reason, volunteerName })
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
