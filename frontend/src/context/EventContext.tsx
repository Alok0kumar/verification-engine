import React, { createContext, useContext, useState, useEffect } from 'react';
import { api, EventDetails } from '../lib/api';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';

interface EventContextType {
  events: EventDetails[];
  selectedEvent: EventDetails | null;
  selectedEventId: string;
  setSelectedEvent: (event: EventDetails) => void;
  selectEventById: (id: string) => void;
  createEvent: (data: { name: string; event_date: string; venue: string; is_active?: boolean }) => Promise<{ success: boolean; event?: EventDetails; error?: string }>;
  updateEventStatus: (eventId: string, params: { is_active?: boolean; is_ended?: boolean; action?: 'open' | 'close' | 'end' } | boolean) => Promise<{ success: boolean; event?: EventDetails; error?: string }>;
  refreshEvents: () => Promise<void>;
  isLoading: boolean;
}

const EventContext = createContext<EventContextType | undefined>(undefined);

export const EventProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [events, setEvents] = useState<EventDetails[]>([]);
  const [selectedEvent, setSelectedEventState] = useState<EventDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const isRefreshingRef = React.useRef(false);

  const refreshEvents = async () => {
    if (isRefreshingRef.current) return;
    isRefreshingRef.current = true;
    try {
      const list = await api.getEvents();

      // If user is a volunteer, strictly lock them to the specific event where they were created
      if (user?.role === 'volunteer') {
        const assignedEventId = user.event_id;
        const assignedEvents = assignedEventId
          ? list.filter(e => e.id === assignedEventId)
          : (list.length > 0 ? [list[0]] : []);

        setEvents(assignedEvents);
        if (assignedEvents.length > 0) {
          setSelectedEventState(assignedEvents[0]);
          localStorage.setItem('entry_engine_selected_event_id', assignedEvents[0].id);
        } else {
          setSelectedEventState(null);
        }
        return;
      }

      setEvents(list);

      // If user is volunteer, ensure their selected event is strictly one of their assigned events
      const savedEventId = localStorage.getItem('entry_engine_selected_event_id');
      if (savedEventId) {
        const found = list.find(e => e.id === savedEventId);
        if (found) {
          setSelectedEventState(found);
          return;
        }
      }

      // Default to first active event or first event in list
      if (list.length > 0) {
        const active = list.find(e => e.is_active) || list[0];
        setSelectedEventState(active);
        localStorage.setItem('entry_engine_selected_event_id', active.id);
      } else {
        setSelectedEventState(null);
      }
    } catch (err) {
      console.error('Failed to load events:', err);
    } finally {
      isRefreshingRef.current = false;
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setIsLoading(false);
      return;
    }

    refreshEvents();

    // Lightweight 8s fallback poll (only when tab is visible);
    // Supabase Realtime handles instant sync on admin actions.
    const timer = setInterval(() => {
      if (!document.hidden) {
        refreshEvents();
      }
    }, 8000);

    // Supabase Realtime subscription for instant admin -> volunteer sync
    let channel: any;
    if (supabase) {
      channel = supabase
        .channel('realtime:events')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => {
          refreshEvents();
        })
        .subscribe();
    }

    return () => {
      clearInterval(timer);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [user?.id, user?.role, user?.event_id]);

  const setSelectedEvent = (event: EventDetails) => {
    // Volunteers cannot switch away from their assigned event
    if (user?.role === 'volunteer' && user?.event_id && event.id !== user.event_id) {
      return;
    }
    setSelectedEventState(event);
    localStorage.setItem('entry_engine_selected_event_id', event.id);
  };

  const selectEventById = (id: string) => {
    // Volunteers cannot switch away from their assigned event
    if (user?.role === 'volunteer' && user?.event_id && id !== user.event_id) {
      return;
    }
    const found = events.find(e => e.id === id);
    if (found) {
      setSelectedEvent(found);
    }
  };

  const createEvent = async (data: { name: string; event_date: string; venue: string; is_active?: boolean }) => {
    try {
      const res = await api.createEvent(data);
      if (res.success && res.data) {
        await refreshEvents();
        setSelectedEvent(res.data);
        return { success: true, event: res.data };
      }
      return { success: false, error: res.error || 'Failed to create event' };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  const updateEventStatus = async (
    eventId: string,
    params: { is_active?: boolean; is_ended?: boolean; action?: 'open' | 'close' | 'end' } | boolean
  ) => {
    try {
      const res = await api.updateEventStatus(eventId, params);
      if (res.success && res.data) {
        setEvents(prev => prev.map(e => (e.id === eventId ? res.data! : e)));
        setSelectedEventState(prev => (prev?.id === eventId ? res.data! : prev));
        return { success: true, event: res.data };
      }
      return { success: false, error: res.error || 'Failed to update event status' };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  };

  return (
    <EventContext.Provider
      value={{
        events,
        selectedEvent,
        selectedEventId: selectedEvent?.id || '00000000-0000-0000-0000-000000000001',
        setSelectedEvent,
        selectEventById,
        createEvent,
        updateEventStatus,
        refreshEvents,
        isLoading
      }}
    >
      {children}
    </EventContext.Provider>
  );
};

export const useEvent = () => {
  const context = useContext(EventContext);
  if (!context) {
    throw new Error('useEvent must be used within an EventProvider');
  }
  return context;
};
