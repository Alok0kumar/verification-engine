import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, CheckCircle2, Clock, Mail, RefreshCw, ArrowUpRight, Shield, Send } from 'lucide-react';
import { api, AttendanceStats, CheckinLog } from '../lib/api';

export const AdminDashboardView: React.FC = () => {
  const [stats, setStats] = useState<AttendanceStats | null>(null);
  const [logs, setLogs] = useState<CheckinLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDispatching, setIsDispatching] = useState(false);
  const eventId = 'event-niet-summit-2026';

  const loadDashboardData = async () => {
    try {
      const [statsData, logsData] = await Promise.all([
        api.getStats(eventId),
        api.getLogs(eventId)
      ]);
      setStats(statsData);
      setLogs(logsData);
    } catch (err) {
      console.error('Error loading dashboard stats:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDispatchEmails = async () => {
    if (!confirm('Start bulk email dispatch for pending participant tickets?')) return;
    setIsDispatching(true);
    try {
      const res = await api.dispatchEmails(eventId);
      alert(`Email dispatch finished! Sent: ${res.sent}, Failed: ${res.failed}`);
      await loadDashboardData();
    } catch (err: any) {
      alert('Error dispatching emails: ' + err.message);
    } finally {
      setIsDispatching(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
    // Auto refresh every 5 seconds for live gate monitoring
    const interval = setInterval(loadDashboardData, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-6 border-b border-white/[0.08]">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Live Gate Attendance</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
            NIET E-CELL Startup Summit 2026
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Real-time participant check-in, ticket generation, and delivery logs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadDashboardData}
            className="btn-brand-secondary px-4 py-2.5 text-xs flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleDispatchEmails}
            disabled={isDispatching}
            className="btn-brand-primary px-5 py-2.5 text-xs flex items-center gap-2"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isDispatching ? 'Dispatching...' : 'Dispatch Tickets'}</span>
          </button>
        </div>
      </div>

      {/* Stats Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-10">
        
        {/* Total Registered */}
        <div className="glass-panel p-6 border-zinc-800 hover:border-zinc-700 transition-all">
          <div className="flex items-center justify-between text-zinc-400 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Registered</span>
            <Users className="w-5 h-5 text-zinc-300" />
          </div>
          <p className="text-3xl sm:text-4xl font-extrabold text-white">
            {stats?.totalRegistered ?? 0}
          </p>
          <p className="text-[11px] text-zinc-500 mt-2">Confirmed attendees</p>
        </div>

        {/* Checked In */}
        <div className="glass-panel p-6 border-emerald-500/20 bg-emerald-950/10 hover:border-emerald-500/40 transition-all">
          <div className="flex items-center justify-between text-emerald-400 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Checked In</span>
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          </div>
          <p className="text-3xl sm:text-4xl font-extrabold text-emerald-300">
            {stats?.checkedIn ?? 0}
          </p>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
              {stats?.attendancePercentage ?? 0}% Turnout
            </span>
          </div>
        </div>

        {/* Remaining */}
        <div className="glass-panel p-6 border-[#ff1f3d]/20 bg-[#ff1f3d]/5 hover:border-[#ff1f3d]/40 transition-all">
          <div className="flex items-center justify-between text-[#ff3350] mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Awaiting Entry</span>
            <Clock className="w-5 h-5 text-[#ff1f3d]" />
          </div>
          <p className="text-3xl sm:text-4xl font-extrabold text-white">
            {stats?.remaining ?? 0}
          </p>
          <p className="text-[11px] text-zinc-500 mt-2">Remaining participants</p>
        </div>

        {/* Email Distribution */}
        <div className="glass-panel p-6 border-zinc-800 hover:border-zinc-700 transition-all">
          <div className="flex items-center justify-between text-zinc-400 mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider">Email Passes</span>
            <Mail className="w-5 h-5 text-[#ff1f3d]" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-white">{stats?.emailStats.accepted ?? 0}</span>
            <span className="text-xs text-zinc-400">sent</span>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-zinc-400 mt-2">
            <span>Pending: <strong className="text-amber-400">{stats?.emailStats.pending ?? 0}</strong></span>
            <span>Failed: <strong className="text-rose-400">{stats?.emailStats.failed ?? 0}</strong></span>
          </div>
        </div>

      </div>

      {/* Live Stream / Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Column: Recent Gate Check-in Stream */}
        <div className="lg:col-span-2 glass-panel p-6 border-zinc-800">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#ff1f3d]" />
              <h3 className="font-bold text-white text-base">Live Gate Activity Stream</h3>
            </div>
            <Link
              to="/admin/participants"
              className="text-xs font-medium text-[#ff3350] hover:text-white flex items-center gap-1 transition-colors"
            >
              <span>Manage Participants</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-xl bg-[#0e0e14] border border-white/[0.06] flex items-center justify-between text-xs hover:border-[#ff1f3d]/30 transition-all"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      log.result === 'SUCCESS'
                        ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                        : log.result === 'ALREADY_CHECKED_IN'
                        ? 'bg-[#ff1f3d] shadow-[0_0_8px_rgba(255,31,61,0.5)]'
                        : 'bg-rose-500'
                    }`}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">
                        {log.participant_name || 'Anonymous Scan'}
                      </span>
                      {log.registration_id && (
                        <span className="px-1.5 py-0.2 rounded bg-zinc-800 text-[10px] text-zinc-300 font-mono">
                          {log.registration_id}
                        </span>
                      )}
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          log.result === 'SUCCESS'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : log.result === 'ALREADY_CHECKED_IN'
                            ? 'bg-[#ff1f3d]/20 text-[#ff4d63]'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {log.result}
                      </span>
                    </div>

                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Verified by <strong className="text-zinc-200">{log.volunteer_name || 'Volunteer'}</strong> via {log.method.toUpperCase()}
                      {log.reason && ` • Reason: "${log.reason}"`}
                    </p>
                  </div>
                </div>

                <span className="text-[11px] text-zinc-500 whitespace-nowrap ml-4">
                  {new Date(log.scanned_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
            ))}

            {logs.length === 0 && (
              <p className="text-center text-zinc-500 text-xs py-16">
                No gate check-in attempts recorded yet.
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Fast Actions & Gate Guidelines */}
        <div className="space-y-6">
          
          <div className="glass-panel-glow p-6 bg-[#0f0a0d]">
            <h3 className="text-base font-bold text-white mb-2 flex items-center gap-2">
              <span className="text-[#ff1f3d]">⚡</span>
              Atomic Gate Concurrency
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed mb-4">
              The system uses transactional locking (`FOR UPDATE` / conditional update) to prevent race conditions. Two volunteers scanning the same ticket simultaneously will result in exactly one successful check-in.
            </p>

            <Link
              to="/scanner"
              className="btn-brand-primary w-full py-3 text-xs gap-2"
            >
              <span>Open Volunteer Scanner</span>
            </Link>
          </div>

          <div className="glass-panel p-6 border-zinc-800">
            <h4 className="text-xs font-bold text-zinc-300 uppercase tracking-wider mb-3">
              Event Configuration
            </h4>
            <div className="space-y-2 text-xs text-zinc-400">
              <div className="flex justify-between py-1.5 border-b border-zinc-800/80">
                <span>Event Date</span>
                <span className="text-white font-medium">Dec 5, 2026</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/80">
                <span>Gate Status</span>
                <span className="text-emerald-400 font-bold">OPEN</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-zinc-800/80">
                <span>Email Subdomain</span>
                <span className="text-zinc-300 font-mono text-[11px]">mail.ecellverifies.online</span>
              </div>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
