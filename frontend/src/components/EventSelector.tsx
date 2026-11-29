import React, { useState } from 'react';
import { Calendar, Plus, ChevronDown, MapPin, Check, AlertCircle } from 'lucide-react';
import { useEvent } from '../context/EventContext';
import { useAuth } from '../context/AuthContext';

function formatEventDate(dateStr?: string) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (!isNaN(d.getTime())) {
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
  return dateStr;
}

export interface EventSelectorProps {
  variant?: 'button' | 'banner';
}

export const EventSelector: React.FC<EventSelectorProps> = ({ variant = 'button' }) => {
  const { events, selectedEvent, selectEventById, createEvent } = useEvent();
  const { role } = useAuth();

  const [isOpen, setIsOpen] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);

  // New Event Form
  const [name, setName] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [venue, setVenue] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !eventDate || !venue) {
      setError('Please fill in Event Name, Date/Time, and Venue.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const res = await createEvent({
        name: name.trim(),
        event_date: eventDate,
        venue: venue.trim(),
        is_active: isActive
      });

      if (res.success) {
        setShowCreateModal(false);
        setName('');
        setEventDate('');
        setVenue('');
        setIsOpen(false);
      } else {
        setError(res.error || 'Failed to create event in database.');
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred while creating the event.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // BANNER VARIANT (Used in Mobile ScannerView directly below Navbar)
  if (variant === 'banner') {
    const isAdmin = role === 'admin';

    return (
      <>
        <div className="relative mb-2.5">
          <div
            onClick={isAdmin ? () => setIsOpen(!isOpen) : undefined}
            role={isAdmin ? 'button' : undefined}
            tabIndex={isAdmin ? 0 : undefined}
            className={`bg-white border border-slate-200 rounded-xl p-2.5 shadow-2xs transition-colors ${
              isAdmin ? 'cursor-pointer hover:border-slate-300 select-none' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      selectedEvent?.checkin_closes_at
                        ? 'bg-slate-700'
                        : selectedEvent?.is_active
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                    }`}
                  />
                  <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                    {selectedEvent ? selectedEvent.name : 'Event Verification'}
                  </h2>
                  <span
                    className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0 ${
                      selectedEvent?.checkin_closes_at
                        ? 'bg-slate-900 text-slate-100 border border-slate-700'
                        : selectedEvent?.is_active
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {selectedEvent?.checkin_closes_at ? 'Ended' : selectedEvent?.is_active ? 'Gate Open' : 'Entry Closed'}
                  </span>
                </div>
                {selectedEvent && (
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate pl-3.5">
                    {selectedEvent.venue} {selectedEvent.event_date ? `• ${formatEventDate(selectedEvent.event_date)}` : ''}
                  </p>
                )}
              </div>

              {/* In admin profile, put arrow in that line to switch event */}
              {isAdmin && (
                <div className="flex items-center justify-center w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-500 shrink-0 transition-colors">
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Dropdown Menu for Banner */}
          {isOpen && isAdmin && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
              <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl bg-white border border-slate-200 shadow-xl z-50 p-2 animate-in fade-in duration-100">
                <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Select Event
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsOpen(false);
                      setShowCreateModal(true);
                    }}
                    className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Event</span>
                  </button>
                </div>

                <div className="max-h-60 overflow-y-auto py-1 space-y-1">
                  {events.map((e) => (
                    <button
                      key={e.id}
                      onClick={(evt) => {
                        evt.stopPropagation();
                        selectEventById(e.id);
                        setIsOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-start justify-between gap-2 ${
                        selectedEvent?.id === e.id
                          ? 'bg-red-50 text-red-700 font-bold border border-red-200'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex-1 truncate">
                        <p className="truncate font-semibold">{e.name}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                          {formatEventDate(e.event_date)} {e.venue ? `• ${e.venue}` : ''}
                        </p>
                      </div>
                      {selectedEvent?.id === e.id && (
                        <Check className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      )}
                    </button>
                  ))}

                  {events.length === 0 && (
                    <p className="text-center text-slate-500 text-xs py-4">No events found.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Modal: Create Event */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-md w-full shadow-modal">
              <h3 className="text-lg font-bold text-slate-900 mb-1">Create New Event</h3>
              <p className="text-xs text-slate-600 mb-5">
                Enter event details to begin participant imports and ticket verification.
              </p>

              {error && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Event Title
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. HackNIET 2026 or Startup Conclave"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Event Date & Time
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="datetime-local"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      required
                      className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Venue
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={venue}
                      onChange={(e) => setVenue(e.target.value)}
                      placeholder="e.g. Main Auditorium, NIET Campus"
                      required
                      className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="isActiveToggleBanner"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded accent-red-600 w-4 h-4"
                  />
                  <label htmlFor="isActiveToggleBanner" className="text-xs text-slate-700 cursor-pointer">
                    Open gate check-ins immediately (Active event)
                  </label>
                </div>

                <div className="flex gap-2.5 justify-end pt-4 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="btn-brand-secondary px-4 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-brand-primary px-5 py-2 text-xs font-semibold"
                  >
                    {isSubmitting ? 'Creating Event...' : 'Create Event'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </>
    );
  }

  // BUTTON VARIANT (Used in Admin Dashboard, Participants, Volunteers)
  if (role === 'volunteer') {
    return (
      <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800 shadow-xs">
        <span className="w-2 h-2 rounded-full bg-red-600" />
        <span className="max-w-[180px] sm:max-w-[240px] truncate">
          {selectedEvent ? selectedEvent.name : 'Assigned Event'}
        </span>
      </div>
    );
  }

  return (
    <>
      <div className="relative">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 transition-colors text-xs font-semibold text-slate-800 shadow-sm"
        >
          <span className="w-2 h-2 rounded-full bg-red-600" />
          <span className="max-w-[180px] sm:max-w-[240px] truncate">
            {selectedEvent ? selectedEvent.name : 'Select Event'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 ml-0.5" />
        </button>

        {/* Dropdown Menu */}
        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <div className="absolute left-0 mt-2 w-80 rounded-xl bg-white border border-slate-200 shadow-lg z-50 p-2 animate-in fade-in duration-100">
              <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Select Event
                </span>
                {role === 'admin' && (
                  <button
                    onClick={() => {
                      setIsOpen(false);
                      setShowCreateModal(true);
                    }}
                    className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Event</span>
                  </button>
                )}
              </div>

              <div className="max-h-56 overflow-y-auto py-1 space-y-1">
                {events.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => {
                      selectEventById(e.id);
                      setIsOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-start justify-between gap-2 ${
                      selectedEvent?.id === e.id
                        ? 'bg-red-50 text-red-700 font-bold border border-red-200'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex-1 truncate">
                      <p className="truncate font-semibold">{e.name}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {formatEventDate(e.event_date)} {e.venue ? `• ${e.venue}` : ''}
                      </p>
                    </div>
                    {selectedEvent?.id === e.id && (
                      <Check className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    )}
                  </button>
                ))}

                {events.length === 0 && (
                  <p className="text-center text-slate-500 text-xs py-4">No events found.</p>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* CREATE EVENT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-md w-full shadow-modal">
            
            <h3 className="text-lg font-bold text-slate-900 mb-1">Create New Event</h3>
            <p className="text-xs text-slate-600 mb-5">
              Enter event details to begin participant imports and ticket verification.
            </p>

            {error && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Event Title
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. HackNIET 2026 or Startup Conclave"
                  required
                  className="w-full bg-white border border-slate-300 rounded-lg px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Event Date & Time
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="datetime-local"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Venue
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    placeholder="e.g. Main Auditorium, NIET Campus"
                    required
                    className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="isActiveToggle"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded accent-red-600 w-4 h-4"
                />
                <label htmlFor="isActiveToggle" className="text-xs text-slate-700 cursor-pointer">
                  Open gate check-ins immediately (Active event)
                </label>
              </div>

              <div className="flex gap-2.5 justify-end pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn-brand-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-brand-primary px-5 py-2 text-xs font-semibold"
                >
                  {isSubmitting ? 'Creating Event...' : 'Create Event'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}
    </>
  );
};
