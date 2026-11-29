import React, { useState, useEffect } from 'react';
import { Search, Download, Upload, CheckCircle2, Clock } from 'lucide-react';
import { api, Participant } from '../lib/api';

export const ParticipantsView: React.FC = () => {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'checked_in' | 'pending'>('all');

  // CSV Import State
  const [showImportModal, setShowImportModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importPreview, setImportPreview] = useState<{
    valid: any[];
    invalid: any[];
    duplicates: any[];
  } | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const eventId = 'event-niet-summit-2026';

  const loadParticipants = async () => {
    try {
      const data = await api.getParticipants(eventId, search);
      setParticipants(data);
    } catch (err) {
      console.error('Error fetching participants:', err);
    }
  };

  useEffect(() => {
    loadParticipants();
  }, [search]);

  // Parse CSV text and preview
  const handlePreviewCsv = () => {
    const lines = csvText.trim().split('\n');
    if (lines.length < 2) {
      alert('CSV must contain a header line and at least one data row.');
      return;
    }

    const header = lines[0].split(',').map(h => h.trim().toLowerCase());
    const regIdx = header.indexOf('registration_id');
    const nameIdx = header.indexOf('name');
    const emailIdx = header.indexOf('email');
    const collegeIdx = header.indexOf('college');
    const phoneIdx = header.indexOf('phone');

    if (regIdx === -1 || nameIdx === -1 || emailIdx === -1) {
      alert('CSV header must contain at least: registration_id, name, email');
      return;
    }

    const valid: any[] = [];
    const invalid: any[] = [];
    const seenRegIds = new Set<string>();
    const duplicates: any[] = [];

    const existingRegMap = new Set(participants.map(p => p.registration_id.toLowerCase()));

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cols = line.split(',').map(c => c.trim());
      const regId = cols[regIdx] || '';
      const name = cols[nameIdx] || '';
      const email = cols[emailIdx] || '';
      const college = collegeIdx !== -1 ? cols[collegeIdx] : '';
      const phone = phoneIdx !== -1 ? cols[phoneIdx] : '';

      if (!regId || !name || !email.includes('@')) {
        invalid.push({ line: i + 1, data: line, reason: 'Invalid or missing fields' });
        continue;
      }

      if (seenRegIds.has(regId.toLowerCase()) || existingRegMap.has(regId.toLowerCase())) {
        duplicates.push({ line: i + 1, regId, name });
        continue;
      }

      seenRegIds.add(regId.toLowerCase());
      valid.push({ registration_id: regId, name, email, college, phone });
    }

    setImportPreview({ valid, invalid, duplicates });
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.valid.length === 0) return;
    setIsImporting(true);
    try {
      const res = await api.importParticipants(eventId, importPreview.valid);
      alert(`Imported ${res.result?.importedCount ?? importPreview.valid.length} participants successfully!`);
      setShowImportModal(false);
      setCsvText('');
      setImportPreview(null);
      await loadParticipants();
    } catch (err: any) {
      alert('Import failed: ' + err.message);
    } finally {
      setIsImporting(false);
    }
  };

  const filteredParticipants = participants.filter(p => {
    if (statusFilter === 'checked_in') return !!p.checked_in_at;
    if (statusFilter === 'pending') return !p.checked_in_at;
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-6 border-b border-zinc-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white">Participants & Tickets</h1>
          <p className="text-xs text-zinc-400 mt-1">Manage attendee registrations, download passes, and reconcile imports.</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowImportModal(true)}
            className="btn-brand-primary px-5 py-2.5 text-xs flex items-center gap-2"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>
        </div>
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, registration ID, or email..."
            className="w-full bg-[#101016] border border-white/10 rounded-full pl-11 pr-4 py-2.5 text-xs text-white focus:outline-none focus:border-[#ff1f3d]"
          />
        </div>

        <div className="flex bg-[#101016] p-1 rounded-full border border-white/[0.08] self-start sm:self-auto">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
              statusFilter === 'all' ? 'bg-[#ff1f3d] text-white shadow-[0_0_15px_rgba(255,31,61,0.4)]' : 'text-zinc-400 hover:text-white'
            }`}
          >
            All ({participants.length})
          </button>
          <button
            onClick={() => setStatusFilter('checked_in')}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
              statusFilter === 'checked_in' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Checked In ({participants.filter(p => !!p.checked_in_at).length})
          </button>
          <button
            onClick={() => setStatusFilter('pending')}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all ${
              statusFilter === 'pending' ? 'bg-zinc-700 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Pending ({participants.filter(p => !p.checked_in_at).length})
          </button>
        </div>
      </div>

      {/* Participants Table */}
      <div className="glass-panel overflow-hidden border-zinc-800">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#12121a] text-zinc-400 uppercase tracking-wider font-semibold border-b border-zinc-800">
              <tr>
                <th className="px-6 py-4">Participant</th>
                <th className="px-6 py-4">Registration ID</th>
                <th className="px-6 py-4">College</th>
                <th className="px-6 py-4">Gate Status</th>
                <th className="px-6 py-4">Email Pass</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {filteredParticipants.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-6 py-4 font-medium text-white">
                    <div>{p.name}</div>
                    <div className="text-[11px] text-zinc-400 font-normal">{p.email}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-mono text-xs font-bold text-[#ff1f3d] bg-[#ff1f3d]/10 px-2.5 py-1 rounded-md">
                      {p.registration_id}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-zinc-300">
                    {p.college || 'NIET Greater Noida'}
                  </td>
                  <td className="px-6 py-4">
                    {p.checked_in_at ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold bg-emerald-500/10 px-2.5 py-1 rounded-full border border-emerald-500/20">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Checked In ({new Date(p.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-zinc-400 bg-zinc-800/60 px-2.5 py-1 rounded-full">
                        <Clock className="w-3 h-3" />
                        Awaiting
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        p.ticket_email_status === 'accepted' || p.ticket_email_status === 'delivered'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : p.ticket_email_status === 'failed'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {p.ticket_email_status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <a
                      href={api.getPdfUrl(eventId, p.id)}
                      download={`Ticket-${p.registration_id}.pdf`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-[#ff1f3d]/20 text-zinc-300 hover:text-white border border-zinc-700/60 transition-colors"
                      title="Download PDF Pass"
                    >
                      <Download className="w-3 h-3" />
                      <span>PDF Pass</span>
                    </a>
                  </td>
                </tr>
              ))}

              {filteredParticipants.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-zinc-500">
                    No participants found matching the criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CSV IMPORT MODAL */}
      {showImportModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="glass-panel-glow p-6 sm:p-8 max-w-2xl w-full bg-[#0a0a0f] border border-[#ff1f3d]/30 max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold text-white mb-2">Import Participants (CSV)</h3>
            <p className="text-xs text-zinc-400 mb-4">
              Paste your CSV data below. Must include headers: <code className="text-[#ff1f3d]">registration_id, name, email, college, phone</code>.
            </p>

            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={`registration_id,name,email,college,phone\nECELL-2026-101,Dev Sharma,dev@example.com,NIET,+919999988888\nECELL-2026-102,Priya Singh,priya@example.com,IIT Delhi,+918888877777`}
              className="w-full h-36 bg-[#12121a] border border-white/10 rounded-xl p-3 font-mono text-xs text-white focus:outline-none focus:border-[#ff1f3d] mb-4"
            />

            <div className="flex gap-3 mb-6">
              <button
                type="button"
                onClick={handlePreviewCsv}
                className="btn-brand-secondary px-5 py-2.5 text-xs font-semibold"
              >
                Validate & Preview
              </button>
            </div>

            {/* Preview Section */}
            {importPreview && (
              <div className="p-4 rounded-xl bg-[#14141d] border border-zinc-800 space-y-3 mb-6">
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    <p className="font-bold text-base">{importPreview.valid.length}</p>
                    <p className="text-[11px]">Valid Rows</p>
                  </div>
                  <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400">
                    <p className="font-bold text-base">{importPreview.duplicates.length}</p>
                    <p className="text-[11px]">Duplicates (Skipped)</p>
                  </div>
                  <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400">
                    <p className="font-bold text-base">{importPreview.invalid.length}</p>
                    <p className="text-[11px]">Invalid Rows</p>
                  </div>
                </div>

                {importPreview.duplicates.length > 0 && (
                  <p className="text-[11px] text-amber-400">
                    ⚠️ Duplicates detected: {importPreview.duplicates.map(d => d.regId).join(', ')}
                  </p>
                )}
              </div>
            )}

            <div className="flex gap-3 justify-end pt-4 border-t border-zinc-800">
              <button
                onClick={() => { setShowImportModal(false); setImportPreview(null); }}
                className="btn-brand-secondary px-5 py-2.5 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmImport}
                disabled={!importPreview || importPreview.valid.length === 0 || isImporting}
                className="btn-brand-primary px-6 py-2.5 text-xs"
              >
                {isImporting ? 'Importing...' : `Import ${importPreview?.valid.length || 0} Participants`}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
