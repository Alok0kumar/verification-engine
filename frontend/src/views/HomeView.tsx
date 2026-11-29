import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Shield, Zap, Mail } from 'lucide-react';

export const HomeView: React.FC = () => {
  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col justify-center bg-slate-50 pb-16">
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-16">
        
        {/* Hero Section */}
        <div className="max-w-4xl mx-auto text-left sm:text-center flex flex-col items-start sm:items-center">
          
          {/* Official E-CELL Logo Presentation */}
          <div className="mb-6 flex items-center justify-center">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-white p-2.5 flex items-center justify-center border border-slate-200 shadow-sm">
              <img
                src="/ecell-logo.jpg"
                alt="Official E-CELL NIET Logo"
                className="w-full h-full object-contain"
              />
            </div>
          </div>

          {/* Small Top Tag */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-semibold tracking-wide uppercase mb-6">
            <span className="w-2 h-2 rounded-full bg-red-600"></span>
            Official Event Access & Verification — NIET E-CELL
          </div>

          {/* Three-Line Clean Solid Headline */}
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.15] mb-6">
            <span className="block">Smart Check-ins.</span>
            <span className="block text-red-600">Instant Response.</span>
            <span className="block">Zero Clutter.</span>
          </h1>

          {/* Subtitle */}
          <p className="text-slate-600 text-base sm:text-lg font-normal max-w-2xl leading-relaxed mb-8">
            Built exclusively for <strong className="text-slate-900">NIET Entrepreneurship Cell</strong>. Powering conclaves, hackathons, and summits with cryptographically secure QR passes and real-time gate verification.
          </p>

          {/* Call to Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            <Link
              to="/scanner"
              className="btn-brand-primary px-6 py-3 text-sm font-semibold gap-2"
            >
              <span>Launch Gate Scanner</span>
              <ArrowRight className="w-4 h-4" />
            </Link>

            <Link
              to="/admin"
              className="btn-brand-secondary px-6 py-3 text-sm font-semibold"
            >
              <span>Open Admin Dashboard</span>
            </Link>
          </div>

        </div>

        {/* Feature Grid with Solid White Cards */}
        <div className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-6">
          
          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:border-slate-300 transition-colors">
            <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center mb-4 text-red-600">
              <Zap className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">Atomic Gate Check-in</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              Guaranteed race-condition prevention with database row locking. Concurrent scans by multiple volunteers produce exactly one successful check-in.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:border-slate-300 transition-colors">
            <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center mb-4 text-red-600">
              <Mail className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">Automated Ticket Passes</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              Generates high-resolution PDF tickets with opaque SHA-256 hashed QR tokens and automatically delivers them to participants via email.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm hover:border-slate-300 transition-colors">
            <div className="w-10 h-10 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center mb-4 text-red-600">
              <Shield className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">Audit & Live Visibility</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              Track attendance rates live, review volunteer gate scan streams, and execute authorized manual check-in overrides with audit logs.
            </p>
          </div>

        </div>

      </div>
    </div>
  );
};
