import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Shield, Zap, Mail } from 'lucide-react';

export const HomeView: React.FC = () => {
  return (
    <div className="relative min-h-[calc(100vh-80px)] flex flex-col justify-center overflow-hidden bg-space-dust pb-16">
      
      {/* Background radial red glow effect */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[500px] bg-gradient-to-b from-[#ff1f3d]/15 via-[#ff1f3d]/5 to-transparent blur-3xl pointer-events-none -z-10 rounded-full" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 sm:pt-20">
        
        {/* Hero Section matching the user's reference image exactly */}
        <div className="max-w-4xl mx-auto text-left sm:text-center flex flex-col items-start sm:items-center">
          
          {/* Small Top Tag in red */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#ff1f3d]/10 border border-[#ff1f3d]/25 text-[#ff2e43] text-xs sm:text-sm font-semibold tracking-wide uppercase mb-6 sm:mb-8">
            <span className="w-2 h-2 rounded-full bg-[#ff1f3d] animate-pulse"></span>
            Official Event & Entry Engine — NIET E-CELL
          </div>

          {/* Three-Line Iconic Headline */}
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight leading-[1.1] mb-6">
            <span className="text-white block">Smart Check-ins.</span>
            <span className="text-[#ff1f3d] block drop-shadow-[0_0_35px_rgba(255,31,61,0.4)]">
              Instant Response.
            </span>
            <span className="text-white block">Zero Clutter.</span>
          </h1>

          {/* Subtitle */}
          <p className="text-zinc-400 text-base sm:text-xl font-normal max-w-2xl leading-relaxed mb-10">
            Built exclusively for <strong className="text-zinc-200">NIET Entrepreneurship Cell</strong>. Powering hackathons, speaker conclaves, startup pitches, and summits with unforgeable QR tickets and atomic gate verification.
          </p>

          {/* Call to Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full sm:w-auto">
            <Link
              to="/scanner"
              className="btn-brand-primary px-8 py-4 text-sm sm:text-base gap-3 group"
            >
              <span>Launch Gate Scanner</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>

            <Link
              to="/admin"
              className="btn-brand-secondary px-8 py-4 text-sm sm:text-base gap-2 flex items-center justify-center"
            >
              <span>Open Admin Dashboard</span>
            </Link>
          </div>

        </div>

        {/* Feature Grid with Dark Glass Panels & Red Accents */}
        <div className="mt-24 grid grid-cols-1 md:grid-cols-3 gap-6">
          
          <div className="glass-panel p-8 hover:border-[#ff1f3d]/40 transition-all group">
            <div className="w-12 h-12 rounded-2xl bg-[#ff1f3d]/10 border border-[#ff1f3d]/30 flex items-center justify-center mb-6 text-[#ff1f3d] group-hover:scale-110 transition-transform">
              <Zap className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Atomic Gate Check-in</h3>
            <p className="text-zinc-400 text-sm leading-relaxed">
              Guaranteed race-condition prevention. Even if multiple volunteers scan the same QR code at the exact same second, only one scan is approved.
            </p>
          </div>

          <div className="glass-panel p-8 hover:border-[#ff1f3d]/40 transition-all group">
            <div className="w-12 h-12 rounded-2xl bg-[#ff1f3d]/10 border border-[#ff1f3d]/30 flex items-center justify-center mb-6 text-[#ff1f3d] group-hover:scale-110 transition-transform">
              <Mail className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Automated Ticket Passes</h3>
            <p className="text-zinc-400 text-sm leading-relaxed">
              Generates high-resolution branded PDF passes with opaque SHA-256 hashed QR tokens and automatically dispatches them via Resend.
            </p>
          </div>

          <div className="glass-panel p-8 hover:border-[#ff1f3d]/40 transition-all group">
            <div className="w-12 h-12 rounded-2xl bg-[#ff1f3d]/10 border border-[#ff1f3d]/30 flex items-center justify-center mb-6 text-[#ff1f3d] group-hover:scale-110 transition-transform">
              <Shield className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Audit & Live Visibility</h3>
            <p className="text-zinc-400 text-sm leading-relaxed">
              Track attendance percentage live, review volunteer gate logs, and perform authorized manual overrides with transparent audit trails.
            </p>
          </div>

        </div>

      </div>
    </div>
  );
};
