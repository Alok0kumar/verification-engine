import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Search, CheckCircle2, AlertTriangle, XCircle, RotateCcw } from 'lucide-react';
import { api, CheckinResult, Participant } from '../lib/api';

export const ScannerView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'scan' | 'manual' | 'history'>('scan');
  const [scanResult, setScanResult] = useState<CheckinResult | null>(null);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [scanHistory, setScanHistory] = useState<Array<{ timestamp: string; result: CheckinResult; input: string }>>([]);

  // Manual Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Participant[]>([]);
  const [selectedParticipant, setSelectedParticipant] = useState<Participant | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [isSubmittingManual, setIsSubmittingManual] = useState(false);

  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const eventId = 'event-niet-summit-2026';

  // Start Camera QR Scanner
  const startScanner = async () => {
    try {
      setScannerError(null);
      if (!html5QrCodeRef.current) {
        html5QrCodeRef.current = new Html5Qrcode('qr-reader-container');
      }

      const qrConfig = { fps: 10, qrbox: { width: 260, height: 260 } };

      await html5QrCodeRef.current.start(
        { facingMode: 'environment' },
        qrConfig,
        async (decodedText) => {
          // Pause scanning while handling result
          if (html5QrCodeRef.current?.isScanning) {
            await html5QrCodeRef.current.pause(true);
          }
          await handleScan(decodedText);
        },
        () => {
          // Ignore frequent scan misses
        }
      );
    } catch (err: any) {
      console.error('Camera initialization error:', err);
      setScannerError(err.message || 'Unable to access device camera. Please check permissions.');
    }
  };

  const stopScanner = async () => {
    try {
      if (html5QrCodeRef.current && html5QrCodeRef.current.isScanning) {
        await html5QrCodeRef.current.stop();
      }
    } catch (err) {
      console.error('Error stopping camera:', err);
    }
  };

  const resumeScanner = async () => {
    setScanResult(null);
    try {
      if (html5QrCodeRef.current) {
        html5QrCodeRef.current.resume();
      } else {
        await startScanner();
      }
    } catch (err) {
      await startScanner();
    }
  };

  // Process Scanned Token
  const handleScan = async (rawInput: string) => {
    // Extract token if input is a URL like https://domain.com/t/<token>
    let token = rawInput.trim();
    if (token.includes('/t/')) {
      token = token.split('/t/').pop() || token;
    }

    try {
      const response = await api.scanQR(eventId, token);
      setScanResult(response);

      setScanHistory(prev => [
        {
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          result: response,
          input: token.substring(0, 10) + '...'
        },
        ...prev
      ]);

      // Simple browser beep for audio feedback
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
      osc.frequency.value = success ? 880 : 220; // High tone for success, low tone for error
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch (e) {
      // AudioContext unavailable or blocked
    }
  };

  // Manual Participant Search
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    try {
      const results = await api.getParticipants(eventId, searchQuery.trim());
      setSearchResults(results);
    } catch (err) {
      console.error('Search error', err);
    }
  };

  // Manual Check-in Submission
  const handleManualCheckin = async (p: Participant) => {
    if (!overrideReason.trim()) {
      alert('Please state a reason for manual check-in override.');
      return;
    }
    setIsSubmittingManual(true);
    try {
      const res = await api.manualCheckin(eventId, p.id, overrideReason.trim());
      setScanResult(res);
      setSelectedParticipant(null);
      setOverrideReason('');
      // refresh search results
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

  useEffect(() => {
    if (activeTab === 'scan') {
      startScanner();
    } else {
      stopScanner();
    }
    return () => {
      stopScanner();
    };
  }, [activeTab]);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 sm:py-10">
      
      {/* Header */}
      <div className="flex items-center justify-between mb-6 pb-4 border-b border-zinc-800">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-[#ff1f3d] animate-ping"></span>
            Gate Scanner
          </h1>
          <p className="text-xs text-zinc-400 mt-1">NIET E-CELL Startup Summit 2026 • Gate 1</p>
        </div>

        {/* Tab switcher */}
        <div className="flex bg-[#101016] p-1 rounded-full border border-white/[0.08]">
          <button
            onClick={() => setActiveTab('scan')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
              activeTab === 'scan' ? 'bg-[#ff1f3d] text-white shadow-[0_0_15px_rgba(255,31,61,0.4)]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Camera
          </button>
          <button
            onClick={() => setActiveTab('manual')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
              activeTab === 'manual' ? 'bg-[#ff1f3d] text-white shadow-[0_0_15px_rgba(255,31,61,0.4)]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Manual
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
              activeTab === 'history' ? 'bg-[#ff1f3d] text-white shadow-[0_0_15px_rgba(255,31,61,0.4)]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            History ({scanHistory.length})
          </button>
        </div>
      </div>

      {/* SCANNER TAB */}
      {activeTab === 'scan' && (
        <div className="space-y-6">
          
          {/* Result Card Overlay / Announcement */}
          {scanResult && (
            <div
              className={`p-6 rounded-2xl border transition-all animate-in fade-in zoom-in-95 duration-200 ${
                scanResult.code === 'SUCCESS'
                  ? 'bg-[#0b1f13] border-emerald-500/50 shadow-[0_0_30px_rgba(16,185,129,0.25)]'
                  : scanResult.code === 'ALREADY_CHECKED_IN'
                  ? 'bg-[#2a0e14] border-[#ff1f3d] shadow-[0_0_30px_rgba(255,31,61,0.35)]'
                  : 'bg-[#181113] border-rose-600/40 shadow-card-dark'
              }`}
            >
              <div className="flex items-start gap-4">
                {scanResult.code === 'SUCCESS' ? (
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0 mt-0.5" />
                ) : scanResult.code === 'ALREADY_CHECKED_IN' ? (
                  <AlertTriangle className="w-8 h-8 text-[#ff1f3d] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-8 h-8 text-rose-500 shrink-0 mt-0.5" />
                )}

                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                        scanResult.code === 'SUCCESS'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : scanResult.code === 'ALREADY_CHECKED_IN'
                          ? 'bg-[#ff1f3d]/20 text-[#ff4d63]'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {scanResult.code.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      {new Date().toLocaleTimeString()}
                    </span>
                  </div>

                  <h3 className="text-xl font-extrabold text-white mt-2">
                    {scanResult.message}
                  </h3>

                  {scanResult.participant && (
                    <div className="mt-4 pt-4 border-t border-white/10 space-y-1.5 text-sm">
                      <p className="text-white font-bold text-base">
                        {scanResult.participant.name}
                      </p>
                      <div className="flex items-center gap-3 text-xs text-zinc-300">
                        <span>ID: <strong className="text-[#ff1f3d]">{scanResult.participant.registration_id}</strong></span>
                        {scanResult.participant.college && (
                          <span>• {scanResult.participant.college}</span>
                        )}
                      </div>
                      {scanResult.participant.checked_in_at && (
                        <p className="text-[11px] text-zinc-400 pt-1">
                          First checked-in at: {new Date(scanResult.participant.checked_in_at).toLocaleTimeString()}
                        </p>
                      )}
                    </div>
                  )}

                  <button
                    onClick={resumeScanner}
                    className="mt-5 w-full btn-brand-primary py-3 text-sm gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Scan Next Ticket</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Camera Frame */}
          <div className="relative glass-panel overflow-hidden border border-white/10 rounded-3xl p-3 sm:p-5">
            <div
              id="qr-reader-container"
              className="w-full rounded-2xl overflow-hidden bg-black aspect-square max-w-[400px] mx-auto border border-zinc-800"
            />

            {scannerError && (
              <div className="p-4 mt-4 bg-rose-950/40 border border-rose-800 rounded-xl text-center">
                <p className="text-xs text-rose-300 mb-3">{scannerError}</p>
                <button
                  onClick={startScanner}
                  className="btn-brand-primary text-xs px-4 py-2"
                >
                  Retry Camera Permission
                </button>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between text-xs text-zinc-400 px-2">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                Camera Live
              </span>
              <span>Point directly at attendee's QR Pass</span>
            </div>
          </div>

          {/* Quick Demo Simulator Buttons for instantaneous testing in browser */}
          <div className="p-4 rounded-2xl bg-[#0f0f15] border border-zinc-800/80">
            <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2.5">
              ⚡ Test Scan Simulator (Simulate Camera Scans)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handleScan('demo-token-aarav-2026')}
                className="px-3 py-2 text-xs font-medium rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/60 transition-colors text-left"
              >
                Scan Aarav (ECELL-001)
              </button>
              <button
                onClick={() => handleScan('demo-token-ananya-2026')}
                className="px-3 py-2 text-xs font-medium rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/60 transition-colors text-left"
              >
                Scan Ananya (ECELL-002)
              </button>
              <button
                onClick={() => handleScan('fake-invalid-token-xyz')}
                className="px-3 py-2 text-xs font-medium rounded-xl bg-zinc-900 hover:bg-zinc-800 text-rose-300 border border-zinc-700/60 transition-colors text-left"
              >
                Scan Fake/Invalid QR
              </button>
              <button
                onClick={() => handleScan('demo-token-rohan-2026')}
                className="px-3 py-2 text-xs font-medium rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/60 transition-colors text-left"
              >
                Scan Rohan (ECELL-003)
              </button>
            </div>
          </div>

        </div>
      )}

      {/* MANUAL SEARCH TAB */}
      {activeTab === 'manual' && (
        <div className="space-y-6">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Name, Reg ID, or Email..."
                className="w-full bg-[#111118] border border-white/10 rounded-full pl-11 pr-4 py-3 text-sm text-white focus:outline-none focus:border-[#ff1f3d] transition-all"
              />
            </div>
            <button
              type="submit"
              className="btn-brand-primary px-6 py-3 text-xs font-bold"
            >
              Search
            </button>
          </form>

          {/* Results List */}
          <div className="space-y-3">
            {searchResults.map((p) => (
              <div
                key={p.id}
                className="glass-panel p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-white text-base">{p.name}</h4>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#ff1f3d]/20 text-[#ff3350] font-semibold">
                      {p.registration_id}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1">
                    {p.email} • {p.college || 'NIET'}
                  </p>
                </div>

                <div className="w-full sm:w-auto flex items-center justify-end">
                  {p.checked_in_at ? (
                    <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-full border border-emerald-500/30">
                      Checked in at {new Date(p.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  ) : (
                    <button
                      onClick={() => setSelectedParticipant(p)}
                      className="w-full sm:w-auto btn-brand-primary px-4 py-2 text-xs"
                    >
                      Check-in
                    </button>
                  )}
                </div>
              </div>
            ))}

            {searchResults.length === 0 && searchQuery && (
              <p className="text-center text-zinc-500 text-xs py-8">No participants found matching "{searchQuery}"</p>
            )}
          </div>

          {/* Override Modal */}
          {selectedParticipant && (
            <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <div className="glass-panel-glow p-6 max-w-md w-full bg-[#0d0d12]">
                <h3 className="text-lg font-bold text-white mb-2">Manual Check-in Override</h3>
                <p className="text-xs text-zinc-400 mb-4">
                  Participant: <strong className="text-white">{selectedParticipant.name}</strong> ({selectedParticipant.registration_id})
                </p>

                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Reason for manual gate check-in:
                </label>
                <textarea
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. Phone battery died, QR scan damaged, manual verification by Lead"
                  className="w-full bg-[#171720] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-[#ff1f3d] mb-4"
                  rows={3}
                />

                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setSelectedParticipant(null)}
                    className="btn-brand-secondary px-4 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleManualCheckin(selectedParticipant)}
                    disabled={isSubmittingManual}
                    className="btn-brand-primary px-5 py-2 text-xs"
                  >
                    {isSubmittingManual ? 'Checking In...' : 'Confirm Check-in'}
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      {/* SCAN HISTORY TAB */}
      {activeTab === 'history' && (
        <div className="space-y-3">
          {scanHistory.map((h, i) => (
            <div key={i} className="glass-panel p-3.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    h.result.success ? 'bg-emerald-500' : 'bg-[#ff1f3d]'
                  }`}
                />
                <div>
                  <p className="text-white font-medium">
                    {h.result.participant?.name || h.result.code}
                  </p>
                  <p className="text-zinc-400 text-[11px]">{h.input}</p>
                </div>
              </div>
              <span className="text-zinc-400">{h.timestamp}</span>
            </div>
          ))}

          {scanHistory.length === 0 && (
            <p className="text-center text-zinc-500 text-xs py-10">No scans recorded in this volunteer session yet.</p>
          )}
        </div>
      )}

    </div>
  );
};
