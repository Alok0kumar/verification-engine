import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { z } from 'zod';
import { env } from './config/env.js';
import { StoreService } from './services/store.service.js';
import { generateTicketPdf } from './services/pdf.service.js';

const app = express();

// Middlewares
app.use(cors({
  origin: '*', // Allow development frontend
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '10mb' }));

// Health Check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'NIET E-CELL EntryEngine Backend'
  });
});

// 1. Events API
app.get('/api/events', async (_req, res) => {
  const events = await StoreService.getEvents();
  res.json({ success: true, data: events });
});

app.get('/api/events/:eventId', async (req, res) => {
  const event = await StoreService.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ success: false, error: 'Event not found' });
  res.json({ success: true, data: event });
});

// 2. Participants API
app.get('/api/events/:eventId/participants', async (req, res) => {
  const search = req.query.search as string | undefined;
  const participants = await StoreService.getParticipants(req.params.eventId, search);
  res.json({ success: true, data: participants });
});

app.post('/api/events/:eventId/participants/import', async (req, res) => {
  const importSchema = z.object({
    participants: z.array(z.object({
      registration_id: z.string().min(1),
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

// 3. Tickets API
app.post('/api/events/:eventId/tickets/generate', async (req, res) => {
  const result = await StoreService.generateTicketsForEligible(req.params.eventId);
  res.json({ success: true, ...result });
});

app.post('/api/events/:eventId/tickets/dispatch', async (req, res) => {
  try {
    const result = await StoreService.dispatchPendingEmails(req.params.eventId);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/events/:eventId/tickets/:participantId/pdf', async (req, res) => {
  const event = await StoreService.getEventById(req.params.eventId);
  if (!event) return res.status(404).json({ error: 'Event not found' });

  const participants = await StoreService.getParticipants(req.params.eventId);
  const p = participants.find(part => part.id === req.params.participantId);
  if (!p) return res.status(404).json({ error: 'Participant not found' });

  const rawToken = p.qr_token_raw || 'preview-demo-token';
  const pdfBuffer = await generateTicketPdf({
    eventName: event.name,
    eventDate: event.event_date,
    venue: event.venue,
    participantName: p.name,
    registrationId: p.registration_id,
    college: p.college,
    token: rawToken
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename=Ticket-${p.registration_id}.pdf`);
  res.send(pdfBuffer);
});

// 4. ATOMIC CHECK-IN API (Scanner)
app.post('/api/events/:eventId/check-ins/qr', async (req, res) => {
  const qrSchema = z.object({
    token: z.string().min(1, 'Token is required'),
    volunteerId: z.string().default('vol-user-01'),
    volunteerName: z.string().default('Gate Volunteer')
  });

  const parsed = qrSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: 'Invalid request payload' });
  }

  const { token, volunteerId, volunteerName } = parsed.data;
  const result = await StoreService.atomicCheckin(req.params.eventId, token, volunteerId, volunteerName);
  res.json(result);
});

// 5. MANUAL CHECK-IN API
app.post('/api/events/:eventId/check-ins/manual', async (req, res) => {
  const manualSchema = z.object({
    participantId: z.string().min(1),
    volunteerId: z.string().default('vol-user-01'),
    volunteerName: z.string().default('Gate Volunteer'),
    reason: z.string().min(3, 'A valid reason is required for manual override')
  });

  const parsed = manualSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message || 'Invalid request' });
  }

  const { participantId, volunteerId, volunteerName, reason } = parsed.data;
  const result = await StoreService.manualCheckin(req.params.eventId, participantId, volunteerId, reason, volunteerName);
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
