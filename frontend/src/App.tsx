import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { EventProvider } from './context/EventContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Navbar } from './components/Navbar';
import { HomeView } from './views/HomeView';
import { ScannerView } from './views/ScannerView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { ParticipantsView } from './views/ParticipantsView';
import { VolunteersView } from './views/VolunteersView';
import { LoginView } from './views/LoginView';

export function App() {
  return (
    <AuthProvider>
      <EventProvider>
        <BrowserRouter>
          <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans selection:bg-red-600 selection:text-white">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomeView />} />
                <Route path="/login" element={<LoginView />} />
                
                {/* Gate Scanner: Accessible to both volunteers and admins */}
                <Route
                  path="/scanner"
                  element={
                    <ProtectedRoute>
                      <ScannerView />
                    </ProtectedRoute>
                  }
                />

                {/* Admin-only Routes */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute requiredRole="admin">
                      <AdminDashboardView />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/participants"
                  element={
                    <ProtectedRoute requiredRole="admin">
                      <ParticipantsView />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/volunteers"
                  element={
                    <ProtectedRoute requiredRole="admin">
                      <VolunteersView />
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </main>
            
            {/* Branded Footer (Desktop & Mobile, Admin & Volunteer) */}
            <footer className="w-full py-4 sm:py-6 px-4 sm:px-6 lg:px-8">
              <div className="max-w-5xl mx-auto relative overflow-hidden bg-white border border-slate-200/90 rounded-2xl shadow-sm px-5 py-3.5 sm:px-8 sm:py-4">
                {/* Top-Left Decorative Pink/Rose Waves */}
                <svg
                  className="absolute top-0 left-0 w-28 sm:w-36 h-full pointer-events-none"
                  viewBox="0 0 150 72"
                  fill="none"
                  preserveAspectRatio="none"
                >
                  <path d="M0 0H128C90 12 46 38 0 72V0Z" fill="#ffe4e6" fillOpacity="0.85" />
                  <path d="M0 0H92C58 14 28 38 0 64V0Z" fill="#fecdd3" fillOpacity="0.8" />
                  <path d="M0 0H62C36 14 16 32 0 50V0Z" fill="#fda4af" fillOpacity="0.55" />
                </svg>

                {/* Bottom-Right Decorative Pink/Rose Waves */}
                <svg
                  className="absolute bottom-0 right-0 w-28 sm:w-36 h-full pointer-events-none"
                  viewBox="0 0 150 72"
                  fill="none"
                  preserveAspectRatio="none"
                >
                  <path d="M150 72H22C62 62 108 36 150 0V72Z" fill="#ffe4e6" fillOpacity="0.85" />
                  <path d="M150 72H60C94 60 124 36 150 12V72Z" fill="#fecdd3" fillOpacity="0.85" />
                  <path d="M150 72H94C118 60 136 42 150 26V72Z" fill="#fb7185" fillOpacity="0.55" />
                </svg>

                <div className="relative z-10 flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-3 sm:gap-5 text-xs sm:text-[13px]">
                  <p className="text-slate-600 font-medium text-center sm:text-left tracking-[-0.01em]">
                    &copy; {new Date().getFullYear()}{' '}
                    <strong className="font-bold text-slate-900">NIET Entrepreneurship Cell.</strong>{' '}
                    All rights reserved.
                  </p>

                  <div className="flex items-center gap-4 shrink-0">
                    <span className="hidden sm:block h-5 w-px bg-slate-300/90" aria-hidden="true" />
                    <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-red-50/95 border border-red-100">
                      <svg
                        className="w-4 h-4 shrink-0"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 2L4 5.5V11.5C4 16.5 7.4 20.9 12 22C16.6 20.9 20 16.5 20 11.5V5.5L12 2Z"
                          fill="#dc2626"
                        />
                        <path
                          d="M9 12.2L11 14.2L15.5 9.7"
                          stroke="#ffffff"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span className="text-slate-900 font-semibold text-xs sm:text-[13px] tracking-[-0.01em]">
                        Entry Verification Engine
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </footer>
          </div>
        </BrowserRouter>
      </EventProvider>
    </AuthProvider>
  );
}

export default App;
