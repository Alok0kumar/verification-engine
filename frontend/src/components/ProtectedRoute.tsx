import React from 'react';
import { Navigate } from 'react-router-dom';
import { ShieldAlert, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: 'admin' | 'volunteer';
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, requiredRole }) => {
  const { user, role, isLoading, signOut } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-red-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Admin has access to all routes (dashboard + scanner)
  if (role === 'admin') {
    return <>{children}</>;
  }

  // STRICT SECURITY CHECK: Terminated volunteer accounts are completely blocked from gate scanner
  if (role === 'volunteer' && user.is_active === false) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-2xl shadow-sm p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
            <ShieldAlert className="w-7 h-7" />
          </div>
          
          <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-red-100 text-red-700 mb-3 border border-red-200">
            Access Terminated
          </span>

          <h2 className="text-xl font-extrabold text-slate-900 mb-2">
            Gate Access Terminated
          </h2>
          
          <p className="text-xs text-slate-600 mb-6 leading-relaxed">
            Your volunteer account (<strong className="text-slate-900">{user.email}</strong>) has been deactivated by the event administrator. You do not have permission to view or use the gate scanner.
          </p>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-left text-[11px] text-slate-500 mb-6 space-y-1">
            <p>• Scanning and ticket verification privileges revoked</p>
            <p>• Manual participant override disabled</p>
            <p>• Contact lead administrator for reinstatement</p>
          </div>

          <button
            onClick={signOut}
            className="w-full btn-brand-primary py-2.5 text-xs font-semibold flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  // If route strictly requires admin role and user is not admin
  if (requiredRole === 'admin') {
    return <Navigate to="/scanner" replace />;
  }

  return <>{children}</>;
};
