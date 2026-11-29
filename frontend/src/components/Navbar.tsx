import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { QrCode, LayoutDashboard, Users, ShieldCheck, UserCheck, LogOut, UserPlus, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar: React.FC = () => {
  const location = useLocation();
  const { user, role, signOut } = useAuth();

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-slate-200 shadow-xs">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2">
        
        {/* Brand: Logo + E-Cell + Entry Verification Engine */}
        <Link to="/" className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center shadow-xs shrink-0">
            <img src="/ecell-logo.jpg" alt="E-CELL Logo" className="w-full h-full object-contain" />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="font-extrabold tracking-tight text-xs sm:text-sm text-slate-900 leading-tight">
              E-Cell NIET
            </span>
            <span className="text-[10px] text-slate-500 font-medium leading-tight">
              Entry Verification Engine
            </span>
          </div>
        </Link>

        {/* Center Nav Links (Desktop Only for Admins) */}
        <nav className="hidden md:flex items-center gap-1">
          {(!user || user.role === 'admin' || user.is_active !== false) && (
            <Link
              to="/scanner"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                isActive('/scanner')
                  ? 'bg-red-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Scanner</span>
            </Link>
          )}

          {role === 'admin' && (
            <>
              <Link
                to="/admin"
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                  isActive('/admin')
                    ? 'bg-red-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </Link>

              <Link
                to="/admin/participants"
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                  isActive('/admin/participants')
                    ? 'bg-red-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Participants</span>
              </Link>

              <Link
                to="/admin/volunteers"
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                  isActive('/admin/volunteers')
                    ? 'bg-red-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Volunteers</span>
              </Link>
            </>
          )}
        </nav>

        {/* User Status (Mobile-Optimized) & Sign Out */}
        <div className="flex items-center gap-2 shrink-0">
          {user && (
            <div className="flex items-center gap-2">
              <div className="flex flex-col text-right">
                {/* Display name above */}
                <span className="text-[11px] sm:text-xs font-bold text-slate-900 leading-tight truncate max-w-[95px] sm:max-w-[160px]">
                  {user.name || user.email.split('@')[0]}
                </span>

                {/* Role below */}
                <div className="flex items-center justify-end gap-1 mt-0.5">
                  {role === 'admin' ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600">
                      <ShieldCheck className="w-2.5 h-2.5 text-red-600" />
                      <span>Admin</span>
                    </span>
                  ) : user.is_active === false ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600">
                      <ShieldAlert className="w-2.5 h-2.5 text-red-600" />
                      <span>Terminated</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                      <UserCheck className="w-2.5 h-2.5 text-emerald-600" />
                      <span>Volunteer</span>
                    </span>
                  )}
                </div>
              </div>

              <button
                onClick={signOut}
                title="Sign Out"
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-red-600 border border-slate-200 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

      </div>
    </header>
  );
};
