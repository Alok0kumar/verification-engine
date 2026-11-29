"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const zod_1 = require("zod");
const env_js_1 = require("./config/env.js");
const store_service_js_1 = require("./services/store.service.js");
const pdf_service_js_1 = require("./services/pdf.service.js");
const app = (0, express_1.default)();
// Middlewares
app.use((0, cors_1.default)({
    origin: '*', // Allow development frontend
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express_1.default.json({ limit: '10mb' }));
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
    const events = await store_service_js_1.StoreService.getEvents();
    res.json({ success: true, data: events });
});
app.get('/api/events/:eventId', async (req, res) => {
    const event = await store_service_js_1.StoreService.getEventById(req.params.eventId);
    if (!event)
        return res.status(404).json({ success: false, error: 'Event not found' });
    res.json({ success: true, data: event });
});
// 2. Participants API
app.get('/api/events/:eventId/participants', async (req, res) => {
    const search = req.query.search;
    const participants = await store_service_js_1.StoreService.getParticipants(req.params.eventId, search);
    res.json({ success: true, data: participants });
});
app.post('/api/events/:eventId/participants/import', async (req, res) => {
    const importSchema = zod_1.z.object({
        participants: zod_1.z.array(zod_1.z.object({
            registration_id: zod_1.z.string().min(1),
            name: zod_1.z.string().min(1),
            email: zod_1.z.string().email(),
            phone: zod_1.z.string().optional(),
            college: zod_1.z.string().optional()
        }))
    });
    const parsed = importSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ success: false, errors: parsed.error.errors });
    }
    const result = await store_service_js_1.StoreService.importParticipants(req.params.eventId, parsed.data.participants);
    res.json({ success: true, result });
});
// 3. Tickets API
app.post('/api/events/:eventId/tickets/generate', async (req, res) => {
    const result = await store_service_js_1.StoreService.generateTicketsForEligible(req.params.eventId);
    res.json({ success: true, ...result });
});
app.post('/api/events/:eventId/tickets/dispatch', async (req, res) => {
    try {
        const result = await store_service_js_1.StoreService.dispatchPendingEmails(req.params.eventId);
        res.json({ success: true, ...result });
    }
    catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});
app.get('/api/events/:eventId/tickets/:participantId/pdf', async (req, res) => {
    const event = await store_service_js_1.StoreService.getEventById(req.params.eventId);
    if (!event)
        return res.status(404).json({ error: 'Event not found' });
    const participants = await store_service_js_1.StoreService.getParticipants(req.params.eventId);
    const p = participants.find(part => part.id === req.params.participantId);
    if (!p)
        return res.status(404).json({ error: 'Participant not found' });
    const rawToken = p.qr_token_raw || 'preview-demo-token';
    const pdfBuffer = await (0, pdf_service_js_1.generateTicketPdf)({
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
    const qrSchema = zod_1.z.object({
        token: zod_1.z.string().min(1, 'Token is required'),
        volunteerId: zod_1.z.string().default('vol-user-01'),
        volunteerName: zod_1.z.string().default('Gate Volunteer')
    });
    const parsed = qrSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: 'Invalid request payload' });
    }
    const { token, volunteerId, volunteerName } = parsed.data;
    const result = await store_service_js_1.StoreService.atomicCheckin(req.params.eventId, token, volunteerId, volunteerName);
    res.json(result);
});
// 5. MANUAL CHECK-IN API
app.post('/api/events/:eventId/check-ins/manual', async (req, res) => {
    const manualSchema = zod_1.z.object({
        participantId: zod_1.z.string().min(1),
        volunteerId: zod_1.z.string().default('vol-user-01'),
        volunteerName: zod_1.z.string().default('Gate Volunteer'),
        reason: zod_1.z.string().min(3, 'A valid reason is required for manual override')
    });
    const parsed = manualSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ success: false, error: parsed.error.errors[0]?.message || 'Invalid request' });
    }
    const { participantId, volunteerId, volunteerName, reason } = parsed.data;
    const result = await store_service_js_1.StoreService.manualCheckin(req.params.eventId, participantId, volunteerId, reason, volunteerName);
    res.json(result);
});
// 6. ATTENDANCE & SUMMARY
app.get('/api/events/:eventId/attendance/summary', async (req, res) => {
    const stats = await store_service_js_1.StoreService.getAttendanceStats(req.params.eventId);
    res.json({ success: true, data: stats });
});
app.get('/api/events/:eventId/logs', async (req, res) => {
    const logs = await store_service_js_1.StoreService.getLogs(req.params.eventId);
    res.json({ success: true, data: logs });
});
// Global Error Handler
app.use((err, _req, res, _next) => {
    console.error('[Server Error]', err);
    res.status(500).json({
        success: false,
        error: err.message || 'Internal Server Error'
    });
});
app.listen(env_js_1.env.PORT, () => {
    console.log(`🚀 NIET E-CELL EntryEngine Backend running on http://localhost:${env_js_1.env.PORT}`);
});
