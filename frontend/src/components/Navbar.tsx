import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Rocket, QrCode, LayoutDashboard, Users, ShieldCheck } from 'lucide-react';

export const Navbar: React.FC = () => {
  const location = useLocation();

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="sticky top-0 z-50 backdrop-blur-md bg-[#040406]/85 border-b border-white/[0.08]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        
        {/* Brand Logo matching the screenshot */}
        <Link to="/" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#ff1f3d] to-[#b91c1c] p-2 flex items-center justify-center shadow-[0_0_20px_rgba(255,31,61,0.45)] group-hover:scale-105 transition-transform">
            <Rocket className="w-5 h-5 text-white" />
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold tracking-wider text-base sm:text-lg text-white">NIET E-CELL</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#ff1f3d]/20 text-[#ff3350] border border-[#ff1f3d]/30">EntryEngine</span>
            </div>
            <span className="text-[10px] text-zinc-400 tracking-wider uppercase font-medium">Verification System</span>
          </div>
        </Link>

        {/* Center Nav Links */}
        <nav className="hidden md:flex items-center gap-1 bg-[#0f0f15] p-1.5 rounded-full border border-white/[0.08]">
          <Link
            to="/scanner"
            className={`px-4 py-2 rounded-full text-xs font-medium transition-all flex items-center gap-2 ${
              isActive('/scanner')
                ? 'bg-[#ff1f3d] text-white shadow-[0_0_15px_rgba(255,31,61,0.5)]'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            Gate Scanner
          </Link>

          <Link
            to="/admin"
            className={`px-4 py-2 rounded-full text-xs font-medium transition-all flex items-center gap-2 ${
              isActive('/admin')
                ? 'bg-[#ff1f3d] text-white shadow-[0_0_15px_rgba(255,31,61,0.5)]'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            Live Dashboard
          </Link>

          <Link
            to="/admin/participants"
            className={`px-4 py-2 rounded-full text-xs font-medium transition-all flex items-center gap-2 ${
              isActive('/admin/participants')
                ? 'bg-[#ff1f3d] text-white shadow-[0_0_15px_rgba(255,31,61,0.5)]'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Participants & Tickets
          </Link>
        </nav>

        {/* Action Button matching the pill button in top right of screenshot */}
        <div className="flex items-center gap-3">
          <Link
            to="/scanner"
            className="hidden sm:inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold text-white bg-gradient-to-r from-[#ff1f3d] to-[#e01431] hover:from-[#ff3350] hover:to-[#eb1a38] shadow-[0_0_20px_rgba(255,31,61,0.45)] hover:shadow-[0_0_30px_rgba(255,31,61,0.65)] hover:-translate-y-0.5 transition-all"
          >
            <ShieldCheck className="w-4 h-4" />
            Volunteer Portal
          </Link>
        </div>

      </div>
    </header>
  );
};
