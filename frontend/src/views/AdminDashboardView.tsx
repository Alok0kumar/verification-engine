import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, CheckCircle2, Clock, Mail, RefreshCw, ArrowUpRight, Shield, Send, Play, Square, Ban, Lock } from 'lucide-react';
import { api, AttendanceStats, CheckinLog } from '../lib/api';
import { useEvent } from '../context/EventContext';
import { EventSelector } from '../components/EventSelector';

export const AdminDashboardView: React.FC = () => {
  const { selectedEvent, selectedEventId, updateEventStatus } = useEvent();

  const [stats, setStats] = useState<AttendanceStats | null>(null);
  const [logs, setLogs] = useState<CheckinLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDispatching, setIsDispatching] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);

  const isEventEnded = Boolean(selectedEvent?.checkin_closes_at);
  const isEntryOpen = Boolean(selectedEvent?.is_active && !isEventEnded);
  const isEntryClosed = Boolean(!selectedEvent?.is_active && !isEventEnded);

  const handleCloseEntry = async () => {
    if (!selectedEventId) return;
    if (!window.confirm('Close gate entry? All volunteer scanners will be disabled and will show that entry has been closed (seats filled / paused). You can reopen entry at any time.')) return;

    setIsTogglingStatus(true);
    try {
      const res = await updateEventStatus(selectedEventId, { action: 'close' });
      if (res.success) {
        await loadDashboardData();
      } else {
        alert(res.error || 'Failed to close entry');
      }
    } catch (err: any) {
      alert(err.message || 'Error closing entry');
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const handleReopenEntry = async () => {
    if (!selectedEventId) return;
    if (!window.confirm('Reopen gate entry? Volunteer scanners will be re-enabled and attendees can be verified again.')) return;

    setIsTogglingStatus(true);
    try {
      const res = await updateEventStatus(selectedEventId, { action: 'open' });
      if (res.success) {
        await loadDashboardData();
      } else {
        alert(res.error || 'Failed to reopen entry');
      }
    } catch (err: any) {
      alert(err.message || 'Error reopening entry');
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const handleEndEvent = async () => {
    if (!selectedEventId) return;
    const confirmed = window.confirm(
      '⚠️ PERMANENT ACTION: Are you sure you want to officially END this event?\n\n' +
      '• Gate scanning will be permanently disabled for all volunteers.\n' +
      '• This event CANNOT be started or reopened again.\n' +
      '• All participant data, check-in history, and volunteer records will persist.'
    );
    if (!confirmed) return;

    setIsTogglingStatus(true);
    try {
      const res = await updateEventStatus(selectedEventId, { action: 'end' });
      if (res.success) {
        await loadDashboardData();
      } else {
        alert(res.error || 'Failed to end event');
      }
    } catch (err: any) {
      alert(err.message || 'Error ending event');
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const loadDashboardData = async () => {
    if (!selectedEventId) return;
    try {
      const [statsData, logsData] = await Promise.all([
        api.getStats(selectedEventId),
        api.getLogs(selectedEventId)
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
    if (!confirm(`Start bulk email dispatch for pending participant passes in "${selectedEvent?.name || 'this event'}"?`)) return;
    setIsDispatching(true);
    try {
      const res = await api.dispatchEmails(selectedEventId);
      if (res.started) {
        alert(
          `Ticket dispatch started in the background for ${res.pendingCount} participant(s)!\n\n` +
          `The Email Passes card (delivered / pending / failed) will update automatically every 5 seconds.`
        );
      } else {
        alert(res.message || 'No pending emails to dispatch.');
      }
      await loadDashboardData();
    } catch (err: any) {
      alert('Error dispatching emails: ' + err.message);
    } finally {
      setIsDispatching(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(() => {
      if (!document.hidden) {
        loadDashboardData();
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [selectedEventId]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-3 mb-2 flex-wrap">
            {isEventEnded ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900 text-slate-100 text-xs font-semibold border border-slate-700">
                <Lock className="w-3 h-3 text-red-400" />
                EVENT ENDED (CONCLUDED)
              </span>
            ) : isEntryOpen ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                GATE OPEN
              </span>
            ) : isEntryClosed ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold border border-amber-200">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                ENTRY CLOSED (SEATS FULL)
              </span>
            ) : null}
            <EventSelector />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {selectedEvent ? selectedEvent.name : 'Select or Create an Event'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {selectedEvent ? `${selectedEvent.venue}` : 'Real-time participant check-in, ticket generation, and delivery logs.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Event Lifecycle Controls */}
          {selectedEvent && (
            isEventEnded ? (
              <div
                className="px-3.5 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-400 border border-slate-200 flex items-center gap-2 cursor-not-allowed select-none"
                title="This event has permanently ended. Gate verification cannot be restarted or reopened."
              >
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                <span>Event Ended</span>
              </div>
            ) : (
              <>
                {/* Close Entry / Reopen Entry Toggle */}
                {isEntryOpen ? (
                  <button
                    onClick={handleCloseEntry}
                    disabled={isTogglingStatus}
                    className="px-3.5 py-2 rounded-lg text-xs font-bold border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 flex items-center gap-1.5 transition-colors shadow-2xs"
                    title="Close entry if seats have been filled or to temporarily pause gate verification. Can be reopened."
                  >
                    <Ban className="w-3.5 h-3.5 text-amber-700" />
                    <span>{isTogglingStatus ? 'Updating...' : 'Close Entry (Seats Full)'}</span>
                  </button>
                ) : (
                  <button
                    onClick={handleReopenEntry}
                    disabled={isTogglingStatus}
                    className="px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 transition-colors shadow-2xs"
                    title="Reopen gate verification for attendees"
                  >
                    <Play className="w-3.5 h-3.5 fill-white text-white" />
                    <span>{isTogglingStatus ? 'Reopening...' : 'Reopen Entry'}</span>
                  </button>
                )}

                {/* Permanently End Event */}
                <button
                  onClick={handleEndEvent}
                  disabled={isTogglingStatus}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold border border-red-300 bg-red-600 hover:bg-red-700 text-white flex items-center gap-1.5 transition-colors shadow-2xs"
                  title="Permanently end event and close all scanning. Cannot be restarted."
                >
                  <Square className="w-3.5 h-3.5 fill-white text-white" />
                  <span>{isTogglingStatus ? 'Ending...' : 'End Event'}</span>
                </button>
              </>
            )
          )}

          <button
            onClick={loadDashboardData}
            className="btn-brand-secondary px-3.5 py-2 text-xs flex items-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleDispatchEmails}
            disabled={isDispatching}
            className="btn-brand-primary px-4 py-2 text-xs flex items-center gap-2"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isDispatching ? 'Dispatching...' : 'Dispatch Tickets'}</span>
          </button>
        </div>
      </div>

      {/* Stats Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        
        {/* Total Registered */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Registered</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900">
            {stats?.totalRegistered ?? 0}
          </p>
          <p className="text-xs text-slate-500 mt-1">Confirmed attendees</p>
        </div>

        {/* Checked In */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Checked In</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <p className="text-3xl font-extrabold text-emerald-600">
              {stats?.checkedIn ?? 0}
            </p>
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              {stats?.attendancePercentage ?? 0}%
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">Verified entries at gate</p>
        </div>

        {/* Remaining */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Awaiting Entry</span>
            <Clock className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900">
            {stats?.remaining ?? 0}
          </p>
          <p className="text-xs text-slate-500 mt-1">Remaining attendees</p>
        </div>

        {/* Email Distribution */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Email Passes</span>
            <Mail className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{stats?.emailStats.accepted ?? 0}</span>
            <span className="text-xs text-slate-500">delivered</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
            <span>Pending: <strong className="text-amber-600">{stats?.emailStats.pending ?? 0}</strong></span>
            <span>Failed: <strong className="text-red-600">{stats?.emailStats.failed ?? 0}</strong></span>
          </div>
        </div>

      </div>

      {/* Live Stream / Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Recent Gate Check-in Stream */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-red-600" />
              <h3 className="font-bold text-slate-900 text-sm">Live Gate Activity Stream</h3>
            </div>
            <Link
              to="/admin/participants"
              className="text-xs font-semibold text-red-600 hover:text-red-700 flex items-center gap-1 transition-colors"
            >
              <span>Manage Participants</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      log.result === 'SUCCESS'
                        ? 'bg-emerald-500'
                        : log.result === 'ALREADY_CHECKED_IN'
                        ? 'bg-red-600'
                        : 'bg-rose-500'
                    }`}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">
                        {log.result === 'INVALID_TICKET' ? 'Anonymous Scan' : (log.participant_name || 'Anonymous Scan')}
                      </span>
                      {log.result !== 'INVALID_TICKET' && log.registration_id && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 text-[10px] text-slate-700 font-mono font-medium">
                          {log.registration_id}
                        </span>
                      )}
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          log.result === 'SUCCESS'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : log.result === 'ALREADY_CHECKED_IN'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {log.result}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Verified by <strong className="text-slate-700">{log.volunteer_name || 'Volunteer'}</strong> via {log.method.toUpperCase()}
                      {log.reason && ` • Reason: "${log.reason}"`}
                    </p>
                  </div>
                </div>

                <span className="text-[11px] text-slate-400 whitespace-nowrap ml-4">
                  {new Date(log.scanned_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
            ))}

            {logs.length === 0 && (
              <p className="text-center text-slate-400 text-xs py-14">
                No gate check-in attempts recorded yet for this event.
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Information & Actions */}
        <div className="space-y-6">
          
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 mb-1.5 flex items-center gap-2">
              <span className="text-red-600">⚡</span>
              Atomic Gate Verification
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Row-level transactional locking prevents double check-ins. If multiple volunteers scan the same ticket at once, only the first is verified.
            </p>

            <Link
              to="/scanner"
              className="btn-brand-primary w-full py-2.5 text-xs font-semibold"
            >
              <span>Open Volunteer Scanner</span>
            </Link>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3">
              Event Details
            </h4>
            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Selected Event</span>
                <span className="text-slate-900 font-medium max-w-[150px] truncate">{selectedEvent?.name || 'None'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Gate Status</span>
                <span className={isEventEnded ? 'text-slate-700 font-bold' : isEntryOpen ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                  {isEventEnded ? 'ENDED' : isEntryOpen ? 'OPEN' : 'ENTRY CLOSED (SEATS FULL)'}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-500">Venue</span>
                <span className="text-slate-900 font-medium max-w-[150px] truncate">{selectedEvent?.venue || 'Campus'}</span>
              </div>
            </div>

            {selectedEvent && (
              <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
                {isEventEnded ? (
                  <div className="w-full py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-400 border border-slate-200 flex items-center justify-center gap-2 cursor-not-allowed">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Event Concluded (Locked)</span>
                  </div>
                ) : (
                  <>
                    {isEntryOpen ? (
                      <button
                        onClick={handleCloseEntry}
                        disabled={isTogglingStatus}
                        className="w-full py-2 rounded-lg text-xs font-bold border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 flex items-center justify-center gap-2 transition-colors"
                      >
                        <Ban className="w-3.5 h-3.5 text-amber-700" />
                        <span>Close Entry (Seats Full)</span>
                      </button>
                    ) : (
                      <button
                        onClick={handleReopenEntry}
                        disabled={isTogglingStatus}
                        className="w-full py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-2 transition-colors shadow-2xs"
                      >
                        <Play className="w-3.5 h-3.5 fill-white text-white" />
                        <span>Reopen Entry</span>
                      </button>
                    )}

                    <button
                      onClick={handleEndEvent}
                      disabled={isTogglingStatus}
                      className="w-full py-2 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white flex items-center justify-center gap-2 transition-colors shadow-2xs"
                    >
                      <Square className="w-3 h-3 fill-white text-white" />
                      <span>Permanently End Event</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

        </div>

      </div>

    </div>
  );
};
