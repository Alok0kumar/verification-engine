# NIET E-CELL EntryEngine | QR Ticketing & Verification System

Official event ticketing, unforgeable QR pass distribution, and atomic gate check-in engine built for **NIET Entrepreneurship Cell**.

---

## 🎨 Theme & Brand Design System
Inspired by the official NIET E-CELL FormHub / EntryEngine brand style:
- **Background:** Deep Pitch Obsidian (`#040406`) with subtle cosmic dust particle overlays.
- **Primary Brand Accent:** Vibrant Crimson Red (`#ff1f3d`) with soft luminescent glow (`box-shadow: 0 0 25px rgba(255, 31, 61, 0.45)`).
- **Typography:** Plus Jakarta Sans & Inter with crisp, high-contrast white headlines.
- **Button Style:** Rounded Pill buttons (`rounded-full`) with crimson gradient, bold white text, and hover lift/glow transitions.

---

## 🚀 Key Features

1. **Gate QR Scanner (`/scanner`):**
   - Mobile-first, fast camera scanning via `html5-qrcode`.
   - Distinct, unambiguous visual states: `SUCCESS`, `ALREADY_CHECKED_IN`, `INVALID_TICKET`, `REVOKED_TICKET`, `CANCELLED_REGISTRATION`, `WRONG_EVENT`.
   - Audio feedback for valid vs. invalid scans.
   - Authorized manual participant lookup fallback by Name, Reg ID, or Email with mandatory override reason and audit trail.
   - Built-in test scan simulator for instant gate testing.

2. **Atomic Concurrency Guarantee:**
   - PostgreSQL row-locking (`FOR UPDATE`) and conditional check-in RPC (`atomic_qr_checkin`).
   - Even if multiple volunteers scan the same QR pass at the exact same millisecond, only the first request succeeds; subsequent scans immediately report `ALREADY_CHECKED_IN`.

3. **Automated Ticket Pipeline & Resend Email Delivery:**
   - Opaque 32-byte cryptographic random token generation (stored as SHA-256 hash).
   - Server-side branded PDF pass generation using `pdfkit` & `qrcode`.
   - Asynchronous queue with Resend transactional email transport and idempotency.

4. **Live Attendance Admin Dashboard (`/admin`):**
   - Live turnout counters, total registered, checked in, remaining, and percentage.
   - Real-time audit activity stream of all volunteer gate actions.
   - CSV participant import with pre-import validation, duplicate detection, and preview.
   - One-click PDF pass download and bulk email distribution.

---

## 🛠️ Project Structure

```text
entry-engine/
├── backend/                  # Independent Node.js + Express API (Deploy to Railway)
│   ├── src/
│   │   ├── config/           # Environment validation & Supabase config
│   │   ├── services/         # PDF generation, QR codes, Resend email & store
│   │   ├── utils/            # Cryptographic token generator & SHA-256 hasher
│   │   └── server.ts         # REST API endpoints & atomic check-in routes
│   ├── package.json
│   └── tsconfig.json
├── frontend/                 # React + Tailwind + Vite (Deploy to Vercel)
│   ├── src/
│   │   ├── components/       # Branded Navbar & UI elements
│   │   ├── views/            # Home, Scanner, Admin Dashboard, Participants
│   │   ├── lib/              # API client & TypeScript interfaces
│   │   ├── App.tsx           # Router configuration
│   │   └── index.css         # Theme styling, glows & custom buttons
│   ├── package.json
│   └── tailwind.config.js
├── supabase/
│   └── migrations/           # Database schema, indexes, and atomic RPC functions
└── README.md
```

---

## 💻 Local Development Setup

### 1. Run the Backend API
```bash
cd backend
npm install
npm run dev
# Running on http://localhost:4000
```

### 2. Run the Frontend Web Application
```bash
cd frontend
npm install
npm run dev
# Running on http://localhost:5173
```

---

## 🗄️ Database Setup (Supabase)
Run the SQL script located in `supabase/migrations/20261129_init_entry_engine.sql` inside your Supabase SQL Editor. It will create all tables, indexes, and the atomic check-in function `atomic_qr_checkin()`.
