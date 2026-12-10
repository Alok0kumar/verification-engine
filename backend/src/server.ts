import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import compression from 'compression';
import { z } from 'zod';
import { env } from './config/env.js';
import { StoreService } from './services/store.service.js';
import { generateTicketPdf } from './services/pdf.service.js';
import { generateTicketToken } from './utils/crypto.js';
import { authenticateToken, requireAdmin, requireStaff, optionalAuthenticateToken } from './middleware/auth.middleware.js';

const app = express();

// Middlewares
const allowedOrigins = env.FRONTEND_URL
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const useRestrictedCors =
  env.NODE_ENV === 'production' &&
  allowedOrigins.length > 0 &&
  !allowedOrigins.every((origin) => origin.startsWith('http://localhost'));

app.use(cors({
  origin: useRestrictedCors ? allowedOrigins : '*',
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-demo-role']
}));
app.use(compression());
app.use(express.json({ limit: '10mb' }));

// Health Check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'NIET E-CELL EntryEngine Backend'
  });
});

// Brevo Transactional Email Webhook (tracks real delivery & hard/soft bounces)
app.post('/api/webhooks/brevo', async (req, res) => {
  try {
    const result = await StoreService.handleBrevoWebhook(req.body);
    res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    console.error('[Brevo Webhook Error]', err.message);
    res.status(200).json({ success: false, error: err.message });
  }
});

// 1. Events API
app.get('/api/events', optionalAuthenticateToken, async (req, res) => {
  const events = await StoreService.getEvents(req.user);
  res.json({ success: true, data: events });
});

// STRICT SECURITY CHECK: Only authenticated Admins can create events
app.post('/api/events', authenticateToken, requireAdmin, async (req, res) => {
  const eventSchema = z.object({
    name: z.string().min(1, 'Event name is required'),
    event_date: z.string().min(1, 'Event date and time is required'),
    venue: z.string().min(1, 'Venue is required'),
    is_active: z.boolean().default(true),
    adminUserId: z.string().optional(),
    adminEmail: z.string().optional()
  });

  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message || 'Invalid input' });
  }

  try {
    const callerAdminId = req.user?.id;
    const callerAdminEmail = req.user?.email;

    const event = await StoreService.createEvent({
      ...parsed.data,
      adminUserId: callerAdminId || parsed.data.adminUserId,
      adminEmail: callerAdminEmail || parsed.data.adminEmail
    });
    res.json({ success: true, data: event });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/events/:eventId', async (req, res) => {
  const event = await StoreService.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ success: false, error: 'Event not found' });
  res.json({ success: true, data: event });
});

app.patch('/api/events/:eventId/status', authenticateToken, requireAdmin, async (req, res) => {
  const { eventId } = req.params;
  const statusSchema = z.object({
    is_active: z.boolean().optional(),
    is_ended: z.boolean().optional(),
    action: z.enum(['open', 'close', 'end']).optional()
  });

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message || 'Invalid status payload' });
  }

  try {
    const updated = await StoreService.updateEventStatus(eventId, parsed.data);
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 2. Participants API
app.get('/api/events/:eventId/participants', async (req, res) => {
  const search = req.query.search as string | undefined;
  const participants = await StoreService.getParticipants(req.params.eventId, search);
  res.json({ success: true, data: participants });
});

// Register Individual Participant (Admin Only)
app.post('/api/events/:eventId/participants', authenticateToken, requireAdmin, async (req, res) => {
  const { eventId } = req.params;
  const participantSchema = z.object({
    name: z.string().min(1, 'Name is required'),
    email: z.string().email('Valid email is required'),
    phone: z.string().optional(),
    college: z.string().optional(),
    registration_id: z.string().optional()
  });

  const parsed = participantSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, errors: parsed.error.errors });
  }

  try {
    const participant = await StoreService.registerParticipant(eventId, parsed.data);
    res.json({
      success: true,
      data: participant,
      pdf_url: `/api/events/${eventId}/tickets/${participant.id}/pdf`
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// STRICT SECURITY CHECK: Only authenticated Admins can import participants
app.post('/api/events/:eventId/participants/import', authenticateToken, requireAdmin, async (req, res) => {
  const importSchema = z.object({
    participants: z.array(z.object({
      registration_id: z.string().optional(),
      name: z.string().min(1),
      email: z.string().email(),
      phone: z.string().optional(),
      college: z.string().optional()
    }))
  });

  const parsed = importSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, errors: parsed.error.errors });
  }

  const result = await StoreService.importParticipants(req.params.eventId, parsed.data.participants);
  res.json({ success: true, result });
});

// 3. Tickets API (Admin Only)
app.post('/api/events/:eventId/tickets/generate', authenticateToken, requireAdmin, async (req, res) => {
  const result = await StoreService.generateTicketsForEligible(req.params.eventId);
  res.json({ success: true, ...result });
});

app.post('/api/events/:eventId/tickets/dispatch', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const result = await StoreService.startBackgroundDispatch(req.params.eventId);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/events/:eventId/participants/:participantId/retry-email', authenticateToken, requireAdmin, async (req, res) => {
  try {
    const result = await StoreService.sendSingleParticipantEmail(req.params.eventId, req.params.participantId);
    res.json({ success: result.success, data: result, error: result.error });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

app.get('/api/events/:eventId/tickets/:participantId/pdf', async (req, res) => {
  const event = await StoreService.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const participants = await StoreService.getParticipants(req.params.eventId);
  const p = participants.find(part => part.id === req.params.participantId);
  if (!p) return res.status(404).json({ error: 'Participant not found' });

  const rawToken = p.qr_token_raw || generateTicketToken(event.id, p.registration_id);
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

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename=Ticket-${p.registration_id}.pdf`);
  res.send(pdfBuffer);
});

// 4. ATOMIC CHECK-IN API (Scanner)
// STRICT SECURITY CHECK: Must be authenticated staff (Volunteer or Admin)
app.post('/api/events/:eventId/check-ins/qr', authenticateToken, requireStaff, async (req, res) => {
  const qrSchema = z.object({
    token: z.string().min(1, 'Token is required'),
    volunteerId: z.string().optional(),
    volunteerName: z.string().optional()
  });

  const parsed = qrSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: 'Invalid request payload' });
  }

  const volunteerId = req.user?.id || parsed.data.volunteerId || 'vol-user-01';
  let callerName = req.user?.name || parsed.data.volunteerName;
  if (!callerName || callerName === 'Gate Staff' || callerName === 'Gate Volunteer' || callerName === 'Gate Volunteer 1') {
    callerName = req.user?.email ? req.user.email.split('@')[0] : 'Staff';
  }
  const cleanName = callerName.replace(/\s*\((Admin|Volunteer)\)$/i, '').trim();
  const volunteerName = req.user?.role === 'admin' ? `${cleanName} (Admin)` : `${cleanName} (Volunteer)`;

  const result = await StoreService.atomicCheckin(req.params.eventId, parsed.data.token, volunteerId, volunteerName);
  res.json(result);
});

// 5. MANUAL CHECK-IN API
// STRICT SECURITY CHECK: Must be authenticated staff (Volunteer or Admin)
app.post('/api/events/:eventId/check-ins/manual', authenticateToken, requireStaff, async (req, res) => {
  const manualSchema = z.object({
    participantId: z.string().min(1),
    volunteerId: z.string().optional(),
    volunteerName: z.string().optional(),
    reason: z.string().min(3, 'A valid reason is required for manual override')
  });

  const parsed = manualSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message || 'Invalid request' });
  }

  const volunteerId = req.user?.id || parsed.data.volunteerId || 'vol-user-01';
  let callerName = req.user?.name || parsed.data.volunteerName;
  if (!callerName || callerName === 'Gate Staff' || callerName === 'Gate Volunteer' || callerName === 'Gate Volunteer 1') {
    callerName = req.user?.email ? req.user.email.split('@')[0] : 'Staff';
  }
  const cleanManualName = callerName.replace(/\s*\((Admin|Volunteer)\)$/i, '').trim();
  const volunteerName = req.user?.role === 'admin' ? `${cleanManualName} (Admin)` : `${cleanManualName} (Volunteer)`;

  const result = await StoreService.manualCheckin(
    req.params.eventId,
    parsed.data.participantId,
    volunteerId,
    parsed.data.reason,
    volunteerName
  );
  res.json(result);
});

// 6. ATTENDANCE & SUMMARY
app.get('/api/events/:eventId/attendance/summary', async (req, res) => {
  const stats = await StoreService.getAttendanceStats(req.params.eventId);
  res.json({ success: true, data: stats });
});

app.get('/api/events/:eventId/logs', async (req, res) => {
  const logs = await StoreService.getLogs(req.params.eventId);
  res.json({ success: true, data: logs });
});

// 7. VOLUNTEERS & STAFF
app.get('/api/events/:eventId/volunteers', async (req, res) => {
  const staff = await StoreService.getVolunteers(req.params.eventId);
  res.json({ success: true, data: staff });
});

// STRICT SECURITY CHECK: Only authenticated Admins can provision volunteers
app.post('/api/events/:eventId/volunteers', authenticateToken, requireAdmin, async (req, res) => {
  const volunteerSchema = z.object({
    name: z.string().min(1, 'Name is required'),
    email: z.string().email('Valid email is required'),
    password: z.string().min(6, 'Password must be at least 6 characters')
  });

  const parsed = volunteerSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message || 'Invalid input' });
  }

  try {
    const result = await StoreService.createVolunteer(req.params.eventId, parsed.data);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// STRICT SECURITY CHECK: Only authenticated Admins can terminate or change volunteer status
app.patch('/api/events/:eventId/volunteers/:volunteerId/status', authenticateToken, requireAdmin, async (req, res) => {
  const statusSchema = z.object({
    is_active: z.boolean()
  });

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: 'is_active boolean is required' });
  }

  try {
    const updated = await StoreService.updateVolunteerStatus(
      req.params.eventId,
      req.params.volunteerId,
      parsed.data.is_active
    );
    res.json({ success: true, data: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// 9. VERIFY CURRENT AUTH USER STATUS
app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json({
    success: true,
    user: req.user
  });
});

// Global Error Handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Server Error]', err);
  res.status(500).json({
    success: false,
    error: err.message || 'Internal Server Error'
  });
});

app.listen(env.PORT, () => {
  console.log(`🚀 NIET E-CELL EntryEngine Backend running on http://localhost:${env.PORT}`);
});
