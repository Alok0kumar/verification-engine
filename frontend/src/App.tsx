import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { HomeView } from './views/HomeView';
import { ScannerView } from './views/ScannerView';
import { AdminDashboardView } from './views/AdminDashboardView';
import { ParticipantsView } from './views/ParticipantsView';

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#040406] text-white flex flex-col font-sans selection:bg-[#ff1f3d] selection:text-white">
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomeView />} />
            <Route path="/scanner" element={<ScannerView />} />
            <Route path="/admin" element={<AdminDashboardView />} />
            <Route path="/admin/participants" element={<ParticipantsView />} />
          </Routes>
        </main>
        
        {/* Footer */}
        <footer className="border-t border-white/[0.06] bg-[#020204] py-8 text-center text-xs text-zinc-500">
          <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p>
              &copy; {new Date().getFullYear()} <strong className="text-zinc-300">NIET Entrepreneurship Cell</strong>. All rights reserved.
            </p>
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#ff1f3d]"></span>
              <span className="text-zinc-400">EntryEngine Gate Verification System</span>
            </div>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
}

export default App;
