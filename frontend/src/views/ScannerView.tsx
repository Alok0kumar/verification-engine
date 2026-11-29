import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { 
  Camera, 
  Square, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  RotateCcw, 
  ShieldAlert, 
  LogOut, 
  QrCode,
  Zap,
  Lock,
  Ban
} from 'lucide-react';
import { api, CheckinResult, Participant } from '../lib/api';
import { useEvent } from '../context/EventContext';
import { useAuth } from '../context/AuthContext';
import { EventSelector } from '../components/EventSelector';

export const ScannerView: React.FC = () => {
  const { user, signOut } = useAuth();
  const { selectedEventId, selectedEvent, refreshEvents } = useEvent();
  const [activeTab, setActiveTab] = useState<'scan' | 'manual' | 'history'>('scan');
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState<CheckinResult | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [scanHistory, setScanHistory] = useState<Array<{ timestamp: string; result: CheckinResult; input: string }>>([]);

  const isEventEnded = Boolean(selectedEvent?.checkin_closes_at);
  const isEntryClosed = Boolean(!selectedEvent?.is_active && !isEventEnded);
  const isEntryOpen = Boolean(selectedEvent?.is_active && !isEventEnded);

  // Manual Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Participant[]>([]);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);

  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const isStartingRef = useRef(false);

  // Start Camera QR Scanner on explicit user click
  const startScanner = async () => {
    if (isEventEnded) {
      setScannerError('Event has ended. Gate verification has officially concluded.');
      return;
    }
    if (isEntryClosed) {
      setScannerError('Entry has been closed (Seats filled / paused by administrator).');
      return;
    }

    if (isStartingRef.current) return;
    isStartingRef.current = true;
    setScannerError(null);
    setScanResult(null);

    try {
      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode('qr-reader-container');
      }

      // Responsive mobile-first viewfinder calculation
      const qrConfig = {
        fps: 12,
        qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const edgeSize = Math.max(160, Math.floor(minEdge * 0.72));
          return { width: edgeSize, height: edgeSize };
        },
        aspectRatio: 1.0
      };

      await html5QrCodeRef.current.start(
        { facingMode: 'environment' },
        qrConfig,
        async (decodedText) => {
          pauseScanner();
          await handleScan(decodedText);
        },
        () => {
          // Ignore scanning misses
        }
      );

      setIsScanning(true);
    } catch (err: any) {
      console.error('Camera initialization error:', err);
      setIsScanning(false);
      setScannerError(
        err.message?.includes('Permission') 
          ? 'Camera permission denied. Please allow camera access in browser settings.'
          : err.message || 'Unable to access device camera. Please check camera permissions.'
      );
    } finally {
      isStartingRef.current = false;
    }
  };

  // Stop Camera QR Scanner
  const stopScanner = async () => {
    try {
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        await html5QrCodeRef.current.stop();
      }
    } catch (err) {
      console.error('Error stopping camera:', err);
    } finally {
      setIsScanning(false);
    }
  };

  // Pause camera video feed and scanning immediately upon detecting QR
  const pauseScanner = () => {
    try {
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        html5QrCodeRef.current.pause(true);
      }
    } catch (e) {
      try {
        html5QrCodeRef.current?.pause();
      } catch (err) {
        console.warn('Could not pause camera:', err);
      }
    }
  };

  // Resume scanning after acknowledging result
  const resumeScanner = async () => {
    setScanResult(null);
    setScannerError(null);
    try {
      if (html5QrCodeRef.current && isScanning) {
        try {
          html5QrCodeRef.current.resume();
        } catch (e) {
          await startScanner();
        }
      } else {
        await startScanner();
      }
    } catch (err) {
      console.error('Error resuming camera:', err);
      await startScanner();
    }
  };

  // Process Scanned Token
  const handleScan = async (rawInput: string) => {
    pauseScanner();

    if (isEventEnded) {
      setScanResult({
        success: false,
        code: 'EVENT_ENDED',
        message: 'This event has ended. Gate verification has concluded.'
      });
      return;
    }
    if (isEntryClosed) {
      setScanResult({
        success: false,
        code: 'ENTRY_CLOSED',
        message: 'Gate entry has been closed (Seats filled / paused by administrator).'
      });
      return;
    }

    let token = rawInput.trim();
    if (token.includes('/t/')) {
      token = token.split('/t/').pop() || token;
    }

    try {
      const volunteerDisplay = user?.name || (user?.role === 'admin' ? 'Tech Head' : user?.email?.split('@')[0] || 'Volunteer');
      const response = await api.scanQR(selectedEventId, token, volunteerDisplay);
      setScanResult(response);

      setScanHistory(prev => [
        {
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          result: response,
          input: token.substring(0, 10) + '...'
        },
        ...prev
      ]);

      playFeedbackSound(response.success);
    } catch (err: any) {
      setScanResult({
        success: false,
        code: 'NETWORK_ERROR',
        message: 'Network timeout or server communication failure'
      });
    }
  };

  const playFeedbackSound = (success: boolean) => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = success ? 'sine' : 'sawtooth';
      osc.frequency.value = success ? 880 : 220;
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch (e) {
      // AudioContext unavailable
    }
  };

  // Manual Participant Search
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !selectedEventId) return;
    try {
      const results = await api.getParticipants(selectedEventId, searchQuery.trim());
      setSearchResults(results);
    } catch (err) {
      console.error('Search error', err);
    }
  };

  // Manual Check-in Submission
  const handleManualCheckin = async (p: Participant) => {
    if (isEventEnded) {
      alert('This event has ended. Manual check-in is permanently locked.');
      return;
    }

    if (isEntryClosed) {
      alert('Gate entry has been closed (Seats filled / paused by administrator).');
      return;
    }

    if (!overrideReason.trim()) {
      alert('Please state a reason for manual check-in override.');
      return;
    }
    setIsSubmittingManual(true);
    try {
      const volunteerDisplay = user?.name || (user?.role === 'admin' ? 'Tech Head' : user?.email?.split('@')[0] || 'Volunteer');
      const res = await api.manualCheckin(selectedEventId, p.id, overrideReason.trim(), volunteerDisplay);
      setScanResult(res);
      setSelectedParticipant(null);
      setOverrideReason('');
      if (res.success || res.code === 'ALREADY_CHECKED_IN') {
        const checkedAt = res.participant?.checked_in_at || new Date().toISOString();
        setSearchResults(prev =>
          prev.map(item => (item.id === p.id ? { ...item, checked_in_at: checkedAt } : item))
        );
      }
      handleSearch({ preventDefault: () => {} } as any);
      setScanHistory(prev => [
        {
          timestamp: new Date().toLocaleTimeString(),
          result: res,
          input: `Manual: ${p.registration_id}`
        },
        ...prev
      ]);
    } catch (err: any) {
      alert('Manual checkin error: ' + err.message);
    } finally {
      setIsSubmittingManual(false);
    }
  };

  // Live polling for event updates (syncs gate open/closed status in real-time)
  useEffect(() => {
    const timer = setInterval(() => {
      refreshEvents();
    }, 1500);
    return () => clearInterval(timer);
  }, []);

  // Automatically halt camera and sync scanner state when event is closed or ended by admin
  useEffect(() => {
    if (selectedEvent) {
      if (isEventEnded) {
        if (isScanning) stopScanner();
        setScannerError('Event has ended. Gate verification has concluded.');
      } else if (isEntryClosed) {
        if (isScanning) stopScanner();
        setScannerError('Entry has been closed (Seats filled / paused by administrator).');
      } else if (isEntryOpen && scannerError) {
        setScannerError(null);
      }
    }
  }, [selectedEvent?.is_active, selectedEvent?.checkin_closes_at, isScanning]);

  // Automatically turn off camera when switching away from scan tab or unmounting
  // Also refresh manual search results when switching to Manual tab
  useEffect(() => {
    if (activeTab !== 'scan') {
      stopScanner();
    }
    if (activeTab === 'manual' && searchQuery.trim() && selectedEventId) {
      api.getParticipants(selectedEventId, searchQuery.trim()).then(setSearchResults).catch(() => {});
    }
    return () => {
      stopScanner();
    };
  }, [activeTab]);

  const isTerminatedVolunteer = user?.role === 'volunteer' && user?.is_active === false;

  if (isTerminatedVolunteer) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-red-200 rounded-2xl shadow-sm p-6 text-center">
          <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-600">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-red-100 text-red-700 mb-2 border border-red-200">
            Access Terminated
          </span>
          <h2 className="text-lg font-extrabold text-slate-900 mb-1.5">
            Gate Access Terminated
          </h2>
          <p className="text-xs text-slate-600 mb-5 leading-relaxed">
            Your volunteer account ({user?.email}) has been deactivated by the administrator. You do not have permission to view or use the gate scanner.
          </p>
          <button
            onClick={signOut}
            className="w-full btn-brand-primary py-2 text-xs font-semibold flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-3 sm:px-4 py-3 sm:py-6">
      
      {/* Event Details Bar (Full name & details, with arrow for admin switch) */}
      <EventSelector variant="banner" />

      {/* Tab Switcher: Compact Mobile-First Bar */}
      <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 w-full mb-3">
        <button
          onClick={() => setActiveTab('scan')}
          className={`flex-1 py-1 rounded-md text-[11px] font-semibold transition-all text-center ${
            activeTab === 'scan' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Camera
        </button>
        <button
          onClick={() => setActiveTab('manual')}
          className={`flex-1 py-1 rounded-md text-[11px] font-semibold transition-all text-center ${
            activeTab === 'manual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Manual
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex-1 py-1 rounded-md text-[11px] font-semibold transition-all text-center ${
            activeTab === 'history' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          History ({scanHistory.length})
        </button>
      </div>

      {/* SCANNER TAB */}
      {activeTab === 'scan' && (
        <div className="space-y-3">
          
          {/* Camera Viewport Container */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs relative min-h-[300px] overflow-hidden">
            
            {/* Live Camera Box (Active) */}
            <div className={`${isScanning ? 'block' : 'hidden'}`}>
              <div
                id="qr-reader-container"
                className="w-full rounded-lg overflow-hidden bg-slate-950 max-w-[340px] mx-auto border border-slate-300"
                style={{ minHeight: '240px' }}
              />

              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600 px-1">
                <span className="flex items-center gap-1.5 font-medium text-emerald-600 text-[11px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                  Camera Live
                </span>
                <span className="text-[10px] text-slate-500">Align QR within frame</span>
              </div>

              {/* Stop Scanning Button (Compact) */}
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={stopScanner}
                  className="py-1.5 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <Square className="w-3 h-3 text-red-600 fill-red-600" />
                  <span>Stop Scanning</span>
                </button>
              </div>
            </div>

            {/* Scan Result Box (Overlaid directly ON TOP of the camera) */}
            {scanResult && (
              <div className="absolute inset-0 z-30 flex items-center justify-center p-3 bg-white/95 backdrop-blur-xs rounded-xl animate-in fade-in zoom-in-95 duration-150">
                <div
                  className={`w-full max-w-sm p-4 rounded-xl border shadow-md transition-all ${
                    scanResult.code === 'SUCCESS'
                      ? 'bg-emerald-50/95 border-emerald-300'
                      : scanResult.code === 'ALREADY_CHECKED_IN'
                      ? 'bg-amber-50/95 border-amber-300'
                      : 'bg-red-50/95 border-red-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {scanResult.code === 'SUCCESS' ? (
                      <div className="w-8 h-8 rounded-full bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-600 shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                    ) : scanResult.code === 'ALREADY_CHECKED_IN' ? (
                      <div className="w-8 h-8 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-600 shrink-0">
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-red-100 border border-red-300 flex items-center justify-center text-red-600 shrink-0">
                        <XCircle className="w-5 h-5" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                            scanResult.code === 'SUCCESS'
                              ? 'bg-emerald-100 text-emerald-800'
                              : scanResult.code === 'ALREADY_CHECKED_IN'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {scanResult.code.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      <h3
                        className={`text-base font-extrabold mt-1 leading-snug ${
                          scanResult.code === 'SUCCESS'
                            ? 'text-emerald-900'
                            : scanResult.code === 'ALREADY_CHECKED_IN'
                            ? 'text-amber-900'
                            : 'text-red-900'
                        }`}
                      >
                        {scanResult.message}
                      </h3>

                      {scanResult.participant && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 space-y-0.5 text-xs">
                          <p className="text-slate-900 font-bold text-sm">
                            {scanResult.participant.name}
                          </p>
                          <div className="flex items-center gap-1.5 text-slate-700 text-[11px] flex-wrap">
                            <span>
                              ID: <strong className="text-slate-900 font-mono">{scanResult.participant.registration_id}</strong>
                            </span>
                            {scanResult.participant.college && (
                              <span>• {scanResult.participant.college}</span>
                            )}
                          </div>
                          {scanResult.participant.checked_in_at && (
                            <p className="text-[10px] text-slate-500 pt-0.5">
                              First checked-in:{' '}
                              {new Date(scanResult.participant.checked_in_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit'
                              })}
                            </p>
                          )}
                        </div>
                      )}

                      <button
                        onClick={resumeScanner}
                        className="mt-3.5 w-full btn-brand-primary py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Scan Next Ticket</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Camera Idle State (When not scanning upon login) */}
            {!isScanning && (
              <div className="py-6 px-3 text-center space-y-3">
                {isEventEnded ? (
                  <div className="relative overflow-hidden p-6 sm:p-7 bg-white border border-slate-200 rounded-2xl text-center max-w-sm mx-auto shadow-sm">
                    {/* Top-left decorative soft pink wave */}
                    <svg
                      className="absolute top-0 left-0 w-24 h-16 pointer-events-none"
                      viewBox="0 0 120 80"
                      fill="none"
                      preserveAspectRatio="none"
                    >
                      <path d="M0 0H120C82 14 48 48 0 68V0Z" fill="#fee2e2" fillOpacity="0.65" />
                      <path d="M0 0H78C48 12 24 32 0 46V0Z" fill="#fecdd3" fillOpacity="0.8" />
                    </svg>

                    {/* Bottom-right decorative layered waves */}
                    <svg
                      className="absolute bottom-0 right-0 w-32 h-20 pointer-events-none"
                      viewBox="0 0 160 100"
                      fill="none"
                      preserveAspectRatio="none"
                    >
                      <path d="M160 100H20C68 94 118 46 160 18V100Z" fill="#fecdd3" fillOpacity="0.75" />
                      <path d="M160 100H78C108 92 132 58 160 44V100Z" fill="#ef4444" />
                    </svg>

                    <div className="relative z-10 flex flex-col items-center">
                      {/* Centered Lock Badge with flanking gradient lines */}
                      <div className="flex items-center justify-center gap-3 w-full mb-3.5">
                        <div className="h-px flex-1 max-w-[64px] bg-gradient-to-l from-red-300/80 to-transparent" />
                        <div className="p-1.5 rounded-full bg-red-50/90">
                          <div className="w-11 h-11 rounded-full bg-red-100/90 flex items-center justify-center text-red-600">
                            <Lock className="w-5 h-5 stroke-[2.2]" />
                          </div>
                        </div>
                        <div className="h-px flex-1 max-w-[64px] bg-gradient-to-r from-red-300/80 to-transparent" />
                      </div>

                      <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">
                        Event Has Ended
                      </h3>

                      <p className="text-xs text-slate-600 leading-relaxed mt-2">
                        Gate verification for this event has concluded.
                        <br />
                        Ticket scanning is now{' '}
                        <span className="font-bold text-red-600">permanently disabled.</span>
                      </p>

                      <div className="mt-5">
                        <span className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-red-50/90 border border-red-200 shadow-2xs">
                          <Lock className="w-3.5 h-3.5 text-red-600 stroke-[2.2]" />
                          <span className="h-3.5 w-px bg-red-200" />
                          <span className="text-xs font-bold text-slate-900">Scanning Concluded</span>
                        </span>
                      </div>
                    </div>
                  </div>
                ) : isEntryClosed ? (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-center space-y-2 max-w-sm mx-auto shadow-xs">
                    <div className="w-10 h-10 mx-auto rounded-full bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700">
                      <Ban className="w-5 h-5" />
                    </div>
                    <h3 className="text-xs font-bold text-amber-900">
                      Entry Has Been Closed
                    </h3>
                    <p className="text-[11px] text-amber-700 leading-relaxed">
                      Hall capacity has been filled (or entry paused by the administrator). Ticket scanning is temporarily paused.
                    </p>
                    <div className="pt-1">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold border border-amber-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-600 animate-pulse"></span>
                        <span>Awaiting Admin to Reopen Entry...</span>
                      </span>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="w-11 h-11 mx-auto rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700 shadow-xs">
                      <QrCode className="w-5 h-5 text-red-600" />
                    </div>

                    <div className="max-w-xs mx-auto">
                      <h3 className="text-xs font-bold text-slate-900">
                        Camera is Idle
                      </h3>
                      <p className="text-[10px] text-slate-500 mt-0.5 leading-tight">
                        Camera is off to save battery. Tap below to start gate pass verification.
                      </p>
                    </div>

                    {scannerError && (
                      <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-left max-w-sm mx-auto">
                        <p className="text-[11px] text-red-700 leading-relaxed">{scannerError}</p>
                      </div>
                    )}

                    {/* Start Scanning Primary Button (Decreased button size) */}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={startScanner}
                        className="btn-brand-primary py-2 px-5 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm active:scale-95"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Start Scanning</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

          </div>

          {/* Quick Demo Simulator Buttons for instantaneous testing on mobile */}
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-1.5 mb-1.5 text-[10px] font-semibold text-slate-600 uppercase tracking-wider">
              <Zap className="w-3 h-3 text-red-600" />
              <span>Fast Check-in Simulator</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => handleScan('demo-token-aarav-2026')}
                className="px-2 py-1.5 text-[10px] font-medium rounded-md bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 shadow-xs transition-colors text-left truncate"
              >
                Scan Aarav (001)
              </button>
              <button
                onClick={() => handleScan('demo-token-ananya-2026')}
                className="px-2 py-1.5 text-[10px] font-medium rounded-md bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 shadow-xs transition-colors text-left truncate"
              >
                Scan Ananya (002)
              </button>
              <button
                onClick={() => handleScan('fake-invalid-token-xyz')}
                className="px-2 py-1.5 text-[10px] font-medium rounded-md bg-white hover:bg-slate-100 text-red-600 border border-slate-200 shadow-xs transition-colors text-left truncate"
              >
                Scan Invalid QR
              </button>
              <button
                onClick={() => handleScan('demo-token-rohan-2026')}
                className="px-2 py-1.5 text-[10px] font-medium rounded-md bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 shadow-xs transition-colors text-left truncate"
              >
                Scan Rohan (003)
              </button>
            </div>
          </div>

        </div>
      )}

      {/* MANUAL SEARCH TAB */}
      {activeTab === 'manual' && (
        <div className="space-y-3">
          <form onSubmit={handleSearch} className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Name, Reg ID, or Email..."
                className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500"
              />
            </div>
            <button
              type="submit"
              className="btn-brand-primary px-3 py-1.5 text-xs font-semibold shrink-0"
            >
              Search
            </button>
          </form>

          {/* Results List */}
          <div className="space-y-2">
            {searchResults.map((p) => (
              <div
                key={p.id}
                className="bg-white border border-slate-200 rounded-lg p-2.5 shadow-xs flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-slate-900 text-xs truncate">{p.name}</h4>
                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-semibold border border-slate-200 shrink-0">
                      {p.registration_id}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 truncate mt-0.5">
                    {p.email} • {p.college || 'NIET'}
                  </p>
                </div>

                <div className="shrink-0">
                  {p.checked_in_at ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>Checked In</span>
                    </span>
                  ) : isEventEnded ? (
                    <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                      Event Ended
                    </span>
                  ) : isEntryClosed ? (
                    <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                      Entry Closed
                    </span>
                  ) : (
                    <button
                      onClick={() => setSelectedParticipant(p)}
                      className="btn-brand-primary px-2.5 py-1 text-[11px]"
                    >
                      Check-in
                    </button>
                  )}
                </div>
              </div>
            ))}

            {searchResults.length === 0 && searchQuery && (
              <p className="text-center text-slate-500 text-xs py-6">No participants found matching "{searchQuery}"</p>
            )}
          </div>

          {/* Override Modal */}
          {selectedParticipant && (
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-3">
              <div className="bg-white border border-slate-200 rounded-xl shadow-xl p-4 max-w-sm w-full">
                <h3 className="text-sm font-bold text-slate-900 mb-1">Manual Check-in Override</h3>
                <p className="text-xs text-slate-500 mb-2.5">
                  Participant: <strong className="text-slate-900">{selectedParticipant.name}</strong> ({selectedParticipant.registration_id})
                </p>

                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Reason for manual gate check-in:
                </label>
                <textarea
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. Phone battery died, QR scan damaged, manual verification by Lead"
                  className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500 mb-2.5"
                  rows={2}
                />

                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setSelectedParticipant(null)}
                    className="btn-brand-secondary px-3 py-1 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleManualCheckin(selectedParticipant)}
                    disabled={isSubmittingManual}
                    className="btn-brand-primary px-3 py-1 text-xs"
                  >
                    {isSubmittingManual ? 'Checking In...' : 'Confirm'}
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      {/* SCAN HISTORY TAB */}
      {activeTab === 'history' && (
        <div className="space-y-2">
          {scanHistory.map((h, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs shadow-xs">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    h.result.success
                      ? 'bg-emerald-500'
                      : h.result.code === 'ALREADY_CHECKED_IN'
                      ? 'bg-amber-500'
                      : 'bg-red-600'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-slate-900 font-semibold text-xs truncate">
                      {h.result.participant?.name || 'Anonymous Scan'}
                    </p>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shrink-0 ${
                        h.result.code === 'SUCCESS'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : h.result.code === 'ALREADY_CHECKED_IN'
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {h.result.code}
                    </span>
                  </div>
                  <p className="text-slate-500 text-[10px] truncate mt-0.5">
                    {h.result.participant?.registration_id ? `${h.result.participant.registration_id} • ` : ''}
                    {h.input}
                  </p>
                </div>
              </div>
              <span className="text-slate-400 text-[10px] shrink-0">{h.timestamp}</span>
            </div>
          ))}

          {scanHistory.length === 0 && (
            <p className="text-center text-slate-500 text-xs py-8">No scans recorded in this volunteer session yet.</p>
          )}
        </div>
      )}

    </div>
  );
};
