import React, { useState, useEffect } from 'react';
import { Search, Download, Upload, CheckCircle2, Clock, UserPlus, AlertCircle, X, RotateCw, FileSpreadsheet } from 'lucide-react';
import * as XLSX from 'xlsx';
import { api, Participant } from '../lib/api';
import { useEvent } from '../context/EventContext';

export const ParticipantsView: React.FC = () => {
  const { selectedEventId, selectedEvent } = useEvent();
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'checked_in' | 'pending' | 'email_failed'>('all');
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const handleRetryEmail = async (p: Participant) => {
    if (!selectedEventId || retryingId) return;
    setRetryingId(p.id);
    try {
      const res = await api.retryParticipantEmail(selectedEventId, p.id);
      await loadParticipants();
      if (!res.success) {
        alert(`Failed to send pass to ${p.email}: ${res.error || 'Unknown error'}`);
      }
    } catch (err: any) {
      alert(`Error resending pass: ${err.message}`);
    } finally {
      setRetryingId(null);
    }
  };

  // Single Participant Registration State
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCollege, setRegCollege] = useState('NIET Greater Noida');
  const [regId, setRegId] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);
  const [createdParticipant, setCreatedParticipant] = useState<Participant | null>(null);

  // CSV Import State
  const [showImportModal, setShowImportModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importPreview, setImportPreview] = useState<{
    valid: any[];
    invalid: any[];
    duplicates: any[];
  } | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  const loadParticipants = async () => {
    if (!selectedEventId) return;
    try {
      const data = await api.getParticipants(selectedEventId, search);
      setParticipants(data);
    } catch (err) {
      console.error('Error fetching participants:', err);
    }
  };

  useEffect(() => {
    loadParticipants();
  }, [search, selectedEventId]);

  // Open Register Modal with Auto-generated Registration ID
  const handleOpenRegisterModal = () => {
    const nextSeq = participants.length + 1;
    setRegId(`REG${String(nextSeq).padStart(5, '0')}`);
    setRegName('');
    setRegEmail('');
    setRegPhone('');
    setRegCollege('NIET Greater Noida');
    setRegisterError(null);
    setCreatedParticipant(null);
    setShowRegisterModal(true);
  };

  const handleRegisterParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) {
      alert('Please select an event first.');
      return;
    }
    if (!regName.trim() || !regEmail.trim()) {
      setRegisterError('Participant Name and Email are required.');
      return;
    }

    setRegisterError(null);
    setIsRegistering(true);

    try {
      const res = await api.registerParticipant(selectedEventId, {
        name: regName.trim(),
        email: regEmail.trim(),
        phone: regPhone.trim(),
        college: regCollege.trim(),
        registration_id: regId.trim()
      });

      if (res.success && res.data) {
        setCreatedParticipant(res.data);
        await loadParticipants();
      } else {
        setRegisterError(res.error || 'Failed to register participant.');
      }
    } catch (err: any) {
      setRegisterError(err.message || 'An error occurred during registration.');
    } finally {
      setIsRegistering(false);
    }
  };

  // Handle .csv file selection
  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = String(evt.target?.result || '');
      setCsvText(content);
      setImportPreview(null);
    };
    reader.readAsText(file);
  };

  // Parse a single CSV line respecting quoted fields
  const parseCsvLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  // Parse CSV text and preview
  const handlePreviewCsv = () => {
    const lines = csvText.trim().split(/\r?\n/);
    if (lines.length < 2) {
      alert('CSV must contain a header line and at least one data row.');
      return;
    }

    const header = parseCsvLine(lines[0]).map(h => h.toLowerCase());
    const findCol = (aliases: string[]) => header.findIndex(h => aliases.includes(h));

    const regIdx = findCol(['registration_id', 'reg_id', 'reg id']);
    const nameIdx = findCol(['name', 'full name', 'participant name']);
    const emailIdx = findCol(['email', 'email address', 'e-mail']);
    const collegeIdx = findCol(['college', 'institute', 'institution', 'organization']);
    const phoneIdx = findCol(['phone', 'mobile no', 'mobile', 'phone number', 'contact']);

    if (nameIdx === -1 || emailIdx === -1) {
      alert('CSV header must contain at least: Name, Email (Registration ID is auto-generated if omitted)');
      return;
    }

    const valid: any[] = [];
    const invalid: any[] = [];
    const seenRegIds = new Set<string>();
    const seenEmails = new Set<string>();
    const duplicates: any[] = [];

    const existingRegMap = new Set(participants.map(p => p.registration_id.toLowerCase()));
    const existingEmailMap = new Set(participants.map(p => p.email.toLowerCase()));
    let seq = participants.length + 1;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cols = parseCsvLine(line);
      let regId = regIdx !== -1 ? (cols[regIdx] || '') : '';
      const name = cols[nameIdx] || '';
      const email = cols[emailIdx] || '';
      const college = collegeIdx !== -1 ? (cols[collegeIdx] || '') : '';
      const phone = phoneIdx !== -1 ? (cols[phoneIdx] || '') : '';

      if (!name || !email.includes('@')) {
        invalid.push({ line: i + 1, data: line, reason: 'Invalid or missing name/email' });
        continue;
      }

      const emailLower = email.toLowerCase();
      if (seenEmails.has(emailLower) || existingEmailMap.has(emailLower)) {
        duplicates.push({ line: i + 1, regId: regId || email, name });
        continue;
      }

      if (!regId) {
        regId = `REG${String(seq).padStart(5, '0')}`;
        while (seenRegIds.has(regId.toLowerCase()) || existingRegMap.has(regId.toLowerCase())) {
          seq++;
          regId = `REG${String(seq).padStart(5, '0')}`;
        }
        seq++;
      } else if (seenRegIds.has(regId.toLowerCase()) || existingRegMap.has(regId.toLowerCase())) {
        duplicates.push({ line: i + 1, regId, name });
        continue;
      }

      seenRegIds.add(regId.toLowerCase());
      seenEmails.add(emailLower);
      valid.push({ registration_id: regId, name, email, college, phone });
    }

    setImportPreview({ valid, invalid, duplicates });
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.valid.length === 0) return;
    setIsImporting(true);
    try {
      const res = await api.importParticipants(selectedEventId, importPreview.valid);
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

  const isEmailFailed = (p: Participant) =>
    p.ticket_email_status === 'failed' || p.ticket_email_status === 'bounced';

  const handleExportCheckedInExcel = () => {
    const checkedInRows = participants.filter(p => !!p.checked_in_at);
    if (checkedInRows.length === 0) {
      alert('No checked-in participants to export yet.');
      return;
    }

    const sheetData = checkedInRows.map(p => ({
      Name: p.name || '',
      Email: p.email || '',
      College: p.college || '',
      Phone: p.phone || ''
    }));

    const worksheet = XLSX.utils.json_to_sheet(sheetData);
    worksheet['!cols'] = [
      { wch: 24 }, // Name
      { wch: 30 }, // Email
      { wch: 28 }, // College
      { wch: 16 }  // Phone
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Checked In');

    const safeEventName = (selectedEvent?.name || 'Event').replace(/[^a-zA-Z0-9_-]+/g, '_');
    XLSX.writeFile(workbook, `CheckedIn-${safeEventName}.xlsx`);
  };

  const filteredParticipants = participants.filter(p => {
    if (statusFilter === 'checked_in') return !!p.checked_in_at;
    if (statusFilter === 'pending') return !p.checked_in_at && !isEmailFailed(p);
    if (statusFilter === 'email_failed') return isEmailFailed(p);
    return !isEmailFailed(p);
  });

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
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Participants & Tickets</h1>
          <p className="text-xs text-slate-500 mt-1">
            {selectedEvent ? `Attendee passes for ${selectedEvent.name}` : 'Manage attendee registrations, download passes, and reconcile imports.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={handleOpenRegisterModal}
            className="btn-brand-primary px-4 py-2 text-xs font-semibold flex items-center gap-2 shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Register Participant</span>
          </button>

          <button
            onClick={() => setShowImportModal(true)}
            className="btn-brand-secondary px-3.5 py-2 text-xs font-semibold flex items-center gap-2"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>
        </div>
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, registration ID, or email..."
            className="w-full bg-white border border-slate-300 rounded-lg pl-10 pr-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 shadow-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                statusFilter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({participants.filter(p => !isEmailFailed(p)).length})
            </button>
            <button
              onClick={() => setStatusFilter('checked_in')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                statusFilter === 'checked_in' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Checked In ({participants.filter(p => !!p.checked_in_at).length})
            </button>
            <button
              onClick={() => setStatusFilter('pending')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                statusFilter === 'pending' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pending ({participants.filter(p => !p.checked_in_at && !isEmailFailed(p)).length})
            </button>
            <button
              onClick={() => setStatusFilter('email_failed')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                statusFilter === 'email_failed' ? 'bg-red-600 text-white shadow-sm' : 'text-red-600 hover:text-red-700'
              }`}
            >
              Email Failed ({participants.filter(p => isEmailFailed(p)).length})
            </button>
          </div>

          {statusFilter === 'checked_in' && (
            <button
              type="button"
              onClick={handleExportCheckedInExcel}
              disabled={participants.filter(p => !!p.checked_in_at).length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors shadow-sm"
              title="Download checked-in participants as Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Download Excel</span>
            </button>
          )}
        </div>
      </div>

      {/* Participants Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-200">
              <tr>
                <th className="px-6 py-3.5">Participant</th>
                <th className="px-6 py-3.5">Registration ID</th>
                <th className="px-6 py-3.5">College</th>
                <th className="px-6 py-3.5">Gate Status</th>
                <th className="px-6 py-3.5">Email Pass</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredParticipants.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-6 py-3.5 font-medium text-slate-900">
                    <div>{p.name}</div>
                    <div className="text-[11px] text-slate-500 font-normal">{p.email}</div>
                  </td>
                  <td className="px-6 py-3.5">
                    <span className="font-mono text-xs font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                      {p.registration_id}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 text-slate-600">
                    {p.college || 'NIET Campus'}
                  </td>
                  <td className="px-6 py-3.5">
                    {p.checked_in_at ? (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Checked In ({new Date(p.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md">
                        <Clock className="w-3 h-3 text-slate-400" />
                        Awaiting
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-3.5">
                    <span
                      title={p.ticket_last_error || undefined}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        p.ticket_email_status === 'accepted' || p.ticket_email_status === 'delivered'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : p.ticket_email_status === 'failed'
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {p.ticket_email_status}
                    </span>
                    {p.ticket_email_status === 'failed' && p.ticket_last_error && (
                      <p
                        className="text-[10px] text-red-600 mt-1 max-w-[180px] truncate"
                        title={p.ticket_last_error}
                      >
                        {p.ticket_last_error}
                      </p>
                    )}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      {p.ticket_email_status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => handleRetryEmail(p)}
                          disabled={retryingId === p.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-semibold transition-colors shadow-sm"
                          title={`Resend gate pass to ${p.email}`}
                        >
                          <RotateCw className={`w-3 h-3 ${retryingId === p.id ? 'animate-spin' : ''}`} />
                          <span>{retryingId === p.id ? 'Sending...' : 'Retry'}</span>
                        </button>
                      )}
                      <a
                        href={api.getPdfUrl(selectedEventId, p.id)}
                        download={`Ticket-${p.registration_id}.pdf`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 font-medium transition-colors shadow-sm"
                        title="Download PDF Pass"
                      >
                        <Download className="w-3 h-3 text-slate-500" />
                        <span>PDF Pass</span>
                      </a>
                    </div>
                  </td>
                </tr>
              ))}

              {filteredParticipants.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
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
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-2xl w-full shadow-modal max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-slate-900 mb-1">Import Participants (CSV)</h3>
            <p className="text-xs text-slate-600 mb-3">
              Upload a <code className="font-semibold">.csv</code> file or paste CSV data below. Required headers:{' '}
              <code className="text-red-600 font-semibold">name, email</code>{' '}
              <span className="text-slate-500">(optional: <code>college, phone</code> — Registration IDs are auto-generated as <code>REG00001</code>, <code>REG00002</code>...)</span>.
            </p>

            <div className="mb-3">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer border border-slate-300 transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>Choose .csv File</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={`name,email,phone,college\nDev Sharma,dev@example.com,+919999988888,NIET Greater Noida\nPriya Singh,priya@example.com,+918888877777,IIT Delhi`}
              className="w-full h-36 bg-slate-50 border border-slate-300 rounded-lg p-3 font-mono text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 mb-4"
            />

            <div className="flex gap-3 mb-5">
              <button
                type="button"
                onClick={handlePreviewCsv}
                className="btn-brand-secondary px-4 py-2 text-xs font-semibold"
              >
                Validate & Preview
              </button>
            </div>

            {/* Preview Section */}
            {importPreview && (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3 mb-5">
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2 rounded bg-emerald-50 border border-emerald-200 text-emerald-800">
                    <p className="font-bold text-base">{importPreview.valid.length}</p>
                    <p className="text-[11px]">Valid Rows</p>
                  </div>
                  <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-800">
                    <p className="font-bold text-base">{importPreview.duplicates.length}</p>
                    <p className="text-[11px]">Duplicates (Skipped)</p>
                  </div>
                  <div className="p-2 rounded bg-red-50 border border-red-200 text-red-800">
                    <p className="font-bold text-base">{importPreview.invalid.length}</p>
                    <p className="text-[11px]">Invalid Rows</p>
                  </div>
                </div>

                {importPreview.duplicates.length > 0 && (
                  <p className="text-[11px] text-amber-700">
                    Duplicates detected: {importPreview.duplicates.map(d => d.regId).join(', ')}
                  </p>
                )}
              </div>
            )}

            <div className="flex gap-2.5 justify-end pt-4 border-t border-slate-200">
              <button
                onClick={() => { setShowImportModal(false); setImportPreview(null); }}
                className="btn-brand-secondary px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmImport}
                disabled={!importPreview || importPreview.valid.length === 0 || isImporting}
                className="btn-brand-primary px-5 py-2 text-xs font-semibold"
              >
                {isImporting ? 'Importing...' : `Import ${importPreview?.valid.length || 0} Participants`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INDIVIDUAL PARTICIPANT REGISTRATION MODAL */}
      {showRegisterModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 max-w-md w-full shadow-modal">
            
            {createdParticipant ? (
              /* Success View with Direct PDF Download */
              <div className="text-center space-y-4">
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600">
                  <CheckCircle2 className="w-6 h-6" />
                </div>

                <div>
                  <h3 className="text-lg font-bold text-slate-900">Participant Registered!</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Official event entry pass and cryptographically signed QR code generated.
                  </p>
                </div>

                {/* Participant Summary Card */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-left space-y-2 text-xs">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-200/70">
                    <span className="text-slate-500">Registration ID</span>
                    <span className="font-mono font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                      {createdParticipant.registration_id}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Name</span>
                    <span className="font-bold text-slate-900">{createdParticipant.name}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Email</span>
                    <span className="text-slate-700">{createdParticipant.email}</span>
                  </div>
                  {createdParticipant.college && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">College</span>
                      <span className="text-slate-700">{createdParticipant.college}</span>
                    </div>
                  )}
                </div>

                {/* Instant PDF Download Action */}
                <div className="space-y-2 pt-1">
                  <a
                    href={api.getPdfUrl(selectedEventId, createdParticipant.id)}
                    download={`EventPass-${createdParticipant.registration_id}.pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full btn-brand-primary py-2.5 text-xs font-semibold flex items-center justify-center gap-2 shadow-xs"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Event Pass (PDF)</span>
                  </a>

                  <p className="text-[10px] text-slate-500">
                    Pass includes event timing, First-Come First-Served advisory, and 256-bit cryptographically signed QR.
                  </p>
                </div>

                <div className="flex gap-2.5 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      handleOpenRegisterModal();
                    }}
                    className="flex-1 btn-brand-secondary py-2 text-xs font-semibold"
                  >
                    Register Another
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRegisterModal(false)}
                    className="flex-1 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              /* Registration Form */
              <div>
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
                      <UserPlus className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 leading-tight">
                        Register Participant
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Individual attendee entry with signed PDF pass
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowRegisterModal(false)}
                    className="text-slate-400 hover:text-slate-600 p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {registerError && (
                  <div className="mb-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                    <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                    <span>{registerError}</span>
                  </div>
                )}

                <form onSubmit={handleRegisterParticipant} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Aryan Dixit"
                      required
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="e.g. aryan@example.com"
                      required
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-slate-700">
                        Registration ID
                      </label>
                      <span className="text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.2 rounded">
                        Auto-Generated
                      </span>
                    </div>
                    <input
                      type="text"
                      value={regId}
                      onChange={(e) => setRegId(e.target.value)}
                      placeholder="REG00001"
                      className="w-full bg-slate-50 font-mono border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600 font-semibold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone (Optional)
                      </label>
                      <input
                        type="tel"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="+91 9876543210"
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        College / Branch
                      </label>
                      <input
                        type="text"
                        value={regCollege}
                        onChange={(e) => setRegCollege(e.target.value)}
                        placeholder="NIET Greater Noida"
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-red-600 focus:ring-1 focus:ring-red-600"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2.5 justify-end pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShowRegisterModal(false)}
                      className="btn-brand-secondary px-4 py-2 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isRegistering}
                      className="btn-brand-primary px-5 py-2 text-xs font-semibold shadow-xs"
                    >
                      {isRegistering ? 'Registering...' : 'Register & Generate Pass'}
                    </button>
                  </div>
                </form>
              </div>
            )}

          </div>
        </div>
      )}

    </div>
  );
};
