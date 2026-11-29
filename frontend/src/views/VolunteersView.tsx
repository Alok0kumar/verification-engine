import React, { useState, useEffect } from 'react';
import { UserPlus, QrCode, Mail, Lock, User, AlertCircle, UserX, UserCheck } from 'lucide-react';
import { api, VolunteerStaff } from '../lib/api';
import { useEvent } from '../context/EventContext';

export const VolunteersView: React.FC = () => {
  const { selectedEventId, selectedEvent } = useEvent();
  const [volunteers, setVolunteers] = useState<VolunteerStaff[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // New Volunteer Form State
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadVolunteers = async () => {
    if (!selectedEventId) return;
    try {
      const data = await api.getVolunteers(selectedEventId);
      setVolunteers(data);
    } catch (err) {
      console.error('Failed to load volunteers from DB:', err);
    }
  };

  useEffect(() => {
    loadVolunteers();
  }, [selectedEventId]);

  const handleToggleStatus = async (volunteerId: string, newStatus: boolean, volunteerName: string) => {
    if (!selectedEventId) return;
    const actionLabel = newStatus ? 'reactivate' : 'terminate';
    const confirmMessage = newStatus
      ? `Are you sure you want to reactivate ${volunteerName}? They will be allowed to scan tickets at the gate.`
      : `Are you sure you want to terminate ${volunteerName}? They will immediately be blocked from scanning tickets at the gate.`;

    if (!window.confirm(confirmMessage)) {
      return;
    }

    setActionLoading(volunteerId);
    try {
      const res = await api.updateVolunteerStatus(selectedEventId, volunteerId, newStatus);
      if (res.success) {
        await loadVolunteers(); // Refetched live from database
      } else {
        alert(res.error || `Failed to ${actionLabel} volunteer`);
      }
    } catch (err: any) {
      alert(`Error updating volunteer status: ${err.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleCreateVolunteer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !password) {
      setError('Name, Email, and a Password (minimum 6 characters) are required.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await api.createVolunteer(selectedEventId, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password: password.trim()
      });

      if (res.success) {
        alert(`Volunteer account created for ${name} (${email})! They can now log in using this email and password.`);
        setShowModal(false);
        setName('');
        setEmail('');
        setPassword('');
        await loadVolunteers();
      } else {
        setError(res.error || 'Failed to create volunteer account.');
      }
    } catch (err: any) {
      setError(err.message || 'Error creating volunteer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold border border-slate-200">
              <span className={`w-2 h-2 rounded-full ${selectedEvent?.checkin_closes_at ? 'bg-slate-700' : selectedEvent?.is_active ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <span className="font-bold">{selectedEvent ? selectedEvent.name : 'No Event Selected'}</span>
            </span>
            {selectedEvent && (
              <span className="text-[11px] text-slate-500 font-medium">
                {selectedEvent.venue} {selectedEvent.event_date ? `• ${new Date(selectedEvent.event_date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Volunteer & Staff Management
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {selectedEvent ? `Gate staff assigned to ${selectedEvent.name}` : 'Create volunteer user accounts for gate scanning.'}
          </p>
        </div>

        <button
          onClick={() => setShowModal(true)}
          className="btn-brand-primary px-4 py-2.5 text-xs flex items-center gap-2"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Create Volunteer User</span>
        </button>
      </div>

      {/* Volunteer Staff Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {volunteers.map((v) => {
          const targetId = v.id || v.user_id;
          const isTerminated = v.is_active === false;

          return (
            <div
              key={targetId}
              className={`bg-white border rounded-xl p-5 shadow-sm transition-all ${
                isTerminated
                  ? 'border-red-200 bg-red-50/20'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full border flex items-center justify-center font-bold text-sm ${
                    isTerminated
                      ? 'bg-red-50 border-red-200 text-red-600'
                      : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}>
                    {v.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className={`font-bold text-sm ${isTerminated ? 'text-slate-600 line-through' : 'text-slate-900'}`}>
                      {v.name}
                    </h3>
                    <p className="text-xs text-slate-500">{v.email}</p>
                  </div>
                </div>

                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                    v.role === 'admin'
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : isTerminated
                      ? 'bg-red-100 text-red-700 border border-red-200'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  {isTerminated && v.role !== 'admin' ? 'TERMINATED' : v.role}
                </span>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                {/* Status indicator: "Active" or "Terminated" */}
                {!isTerminated ? (
                  <span className="flex items-center gap-1.5 text-slate-700 font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    Active
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-red-600 font-medium">
                    <span className="w-2 h-2 rounded-full bg-red-500"></span>
                    Terminated
                  </span>
                )}

                {/* Action button */}
                {v.role === 'admin' ? (
                  <div className="flex items-center gap-1.5 text-slate-500 font-medium">
                    <QrCode className="w-3.5 h-3.5 text-red-600" />
                    <span>Admin</span>
                  </div>
                ) : !isTerminated ? (
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(targetId, false, v.name)}
                    disabled={actionLoading === targetId}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border border-red-300 text-red-600 hover:bg-red-50 hover:border-red-400 transition-colors disabled:opacity-50"
                    title="Terminate volunteer gate access"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>{actionLoading === targetId ? 'Terminating...' : 'Terminate'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(targetId, true, v.name)}
                    disabled={actionLoading === targetId}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors disabled:opacity-50"
                    title="Reactivate volunteer gate access"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{actionLoading === targetId ? 'Reactivating...' : 'Reactivate'}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* CREATE VOLUNTEER MODAL */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl p-6 sm:p-8 max-w-md w-full">
            <h3 className="text-lg font-bold text-slate-900 mb-1">Create Volunteer Account</h3>
            <p className="text-xs text-slate-500 mb-6">
              Create credentials for volunteer gate staff to log in and verify attendee tickets.
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCreateVolunteer} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Volunteer Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Volunteer Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="volunteer@ecellniet.com"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Volunteer Password (Minimum 6 characters)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Set volunteer login password"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1 pl-1">
                  Share these credentials with the volunteer for gate login.
                </p>
              </div>

              <div className="flex gap-2.5 justify-end pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-brand-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-brand-primary px-5 py-2 text-xs"
                >
                  {isSubmitting ? 'Creating...' : 'Create Volunteer'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
};
