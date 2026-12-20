import React, { useMemo, useState } from 'react';
import {
  X,
  FileText,
  Download,
  Printer,
  Sparkles,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Cpu,
  Image as ImageIcon,
  Table,
  HelpCircle,
  ClipboardList,
  IndianRupee,
  DollarSign,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { CircuitComponent, CircuitWire, SimulationResult } from '../types/circuit';
import {
  CostCurrency,
  LabReportOptions,
  buildDefaultObjective,
  buildDefaultTitle,
} from '../services/pdfReportData';
import { isIndianRegion } from '../services/billingService';
import { soundFX } from '../audio/SoundFX';
import { NativeBridge } from '../utils/nativeBridge';

const PROFILE_STORAGE_KEY = 'electrolab_pdf_student_profile';

interface SavedStudentProfile {
  studentName: string;
  rollNumber: string;
  collegeName: string;
  instructorName: string;
  subjectName: string;
  currency: CostCurrency;
}

function loadSavedProfile(): SavedStudentProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedStudentProfile>;
      return {
        studentName: parsed.studentName || '',
        rollNumber: parsed.rollNumber || '',
        collegeName: parsed.collegeName || '',
        instructorName: parsed.instructorName || '',
        subjectName: parsed.subjectName || 'Basic Electronics Lab',
        currency: parsed.currency === 'USD' || parsed.currency === 'INR' ? parsed.currency : isIndianRegion() ? 'INR' : 'USD',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    studentName: '',
    rollNumber: '',
    collegeName: '',
    instructorName: '',
    subjectName: 'Basic Electronics Lab',
    currency: isIndianRegion() ? 'INR' : 'USD',
  };
}

function saveProfile(profile: SavedStudentProfile) {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

export interface LabReportModalProps {
  components: CircuitComponent[];
  wires: CircuitWire[];
  simulation: SimulationResult;
  activeExperimentTitle?: string | null;
  isPro?: boolean;
  onCapture3DSnapshot?: () => string | null;
  onClose: () => void;
  onSuccess?: (message: string) => void;
  onError?: (message: string) => void;
}

export const LabReportModal: React.FC<LabReportModalProps> = ({
  components,
  wires,
  simulation,
  activeExperimentTitle,
  isPro = false,
  onCapture3DSnapshot,
  onClose,
  onSuccess,
  onError,
}) => {
  const initialProfile = useMemo(() => loadSavedProfile(), []);
  const hasLogicGates = useMemo(
    () =>
      components.some(
        (c) =>
          c.type === 'gate_and' ||
          c.type === 'gate_or' ||
          c.type === 'gate_not' ||
          c.type === 'gate_xor'
      ),
    [components]
  );

  const [experimentTitle, setExperimentTitle] = useState<string>(() =>
    buildDefaultTitle(components, activeExperimentTitle)
  );
  const [studentName, setStudentName] = useState<string>(initialProfile.studentName);
  const [rollNumber, setRollNumber] = useState<string>(initialProfile.rollNumber);
  const [collegeName, setCollegeName] = useState<string>(initialProfile.collegeName);
  const [instructorName, setInstructorName] = useState<string>(initialProfile.instructorName);
  const [subjectName, setSubjectName] = useState<string>(initialProfile.subjectName);
  const [date, setDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [objective, setObjective] = useState<string>(() => buildDefaultObjective(components));
  const [currency, setCurrency] = useState<CostCurrency>(initialProfile.currency);

  const [include3DSnapshot, setInclude3DSnapshot] = useState<boolean>(true);
  const [includeSchematic, setIncludeSchematic] = useState<boolean>(true);
  const [includeTruthTable, setIncludeTruthTable] = useState<boolean>(hasLogicGates);
  const [includeVivaQuestions, setIncludeVivaQuestions] = useState<boolean>(true);
  const [includeBlankObservations, setIncludeBlankObservations] = useState<boolean>(true);

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [errorText, setErrorText] = useState<string>('');
  const [doneInfo, setDoneInfo] = useState<{ fileName: string; pages: number } | null>(null);

  const estimatedPages = useMemo(() => {
    let extra = 0;
    if (wires.length > 22) extra += 1;
    if (components.length > 18) extra += 1;
    return Math.min(6, 5 + extra);
  }, [components.length, wires.length]);

  const buildOptions = (): LabReportOptions => ({
    experimentTitle: experimentTitle.trim() || buildDefaultTitle(components, activeExperimentTitle),
    studentName: studentName.trim(),
    rollNumber: rollNumber.trim(),
    collegeName: collegeName.trim(),
    instructorName: instructorName.trim(),
    subjectName: subjectName.trim() || 'Basic Electronics Lab',
    date,
    objective: objective.trim() || buildDefaultObjective(components),
    currency,
    include3DSnapshot,
    includeSchematic,
    includeTruthTable: hasLogicGates && includeTruthTable,
    includeVivaQuestions,
    includeBlankObservations,
    isProVerified: isPro,
  });

  const handleGeneratePdf = async () => {
    if (components.length === 0) {
      setErrorText('Add at least one component to the workbench before exporting a report.');
      return;
    }

    setErrorText('');
    setDoneInfo(null);
    setIsGenerating(true);
    setStatusLabel('Saving profile & capturing diagrams...');
    soundFX.playClick(1.1);
    NativeBridge.haptic('medium');

    saveProfile({
      studentName: studentName.trim(),
      rollNumber: rollNumber.trim(),
      collegeName: collegeName.trim(),
      instructorName: instructorName.trim(),
      subjectName: subjectName.trim() || 'Basic Electronics Lab',
      currency,
    });

    try {
      const live3d = include3DSnapshot && onCapture3DSnapshot ? onCapture3DSnapshot() : null;
      setStatusLabel('Loading PDF engine & building pages...');

      // Lazy-load the PDF generator module (which dynamically imports jspdf!)
      const { exportLabReportPdf } = await import('../services/pdfReportGenerator');
      const result = await exportLabReportPdf(components, wires, simulation, buildOptions(), live3d);

      setDoneInfo({ fileName: result.fileName, pages: result.pageCount });
      soundFX.playVictory();
      NativeBridge.haptic('success');
      try {
        confetti({
          particleCount: 65,
          spread: 60,
          origin: { y: 0.65 },
          colors: ['#06b6d4', '#10b981', '#38bdf8', '#f59e0b'],
        });
      } catch {
        // ignore confetti failure
      }

      const msg =
        result.sharedVia === 'capacitor_fileprovider'
          ? `Shared ${result.pageCount}-page PDF (${result.fileName})`
          : `Downloaded ${result.pageCount}-page PDF (${result.fileName})`;
      onSuccess?.(msg);
    } catch (err) {
      console.error('[LabReportModal] PDF generation failed:', err);
      const message =
        err instanceof Error ? err.message : 'Unable to generate PDF. Try the Print / HTML fallback.';
      setErrorText(message);
      onError?.(message);
    } finally {
      setIsGenerating(false);
      setStatusLabel('');
    }
  };

  const handlePrintFallback = async () => {
    soundFX.playClick();
    saveProfile({
      studentName: studentName.trim(),
      rollNumber: rollNumber.trim(),
      collegeName: collegeName.trim(),
      instructorName: instructorName.trim(),
      subjectName: subjectName.trim() || 'Basic Electronics Lab',
      currency,
    });
    const { openPrintableHtmlFallback } = await import('../services/pdfReportGenerator');
    openPrintableHtmlFallback(components, wires, simulation, buildOptions());
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-4 animate-in fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[94vh] overflow-y-auto glass-modal rounded-3xl p-4 sm:p-6 shadow-2xl border border-cyan-500/35 text-slate-200 space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-2xl bg-gradient-to-br from-cyan-500/25 to-emerald-500/20 border border-cyan-400/40 text-cyan-300">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base sm:text-lg text-white leading-tight flex items-center gap-2">
                <span>Export PDF Lab Report &amp; BOM</span>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 font-black">
                  A4 • {estimatedPages} PAGES
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Submission-ready engineering report with IEEE schematic, BOM color bands, live measurements &amp; viva prep
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
          <span className="px-2.5 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-cyan-300">
            {components.length} Components
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-sky-300">
            {wires.length} Wires
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-emerald-300">
            I: {(Math.abs(simulation.totalCurrent) * 1000).toFixed(2)} mA
          </span>
          <span className="px-2.5 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-amber-300">
            P: {(Math.abs(simulation.totalPower) * 1000).toFixed(2)} mW
          </span>
          {hasLogicGates && (
            <span className="px-2.5 py-1 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-300 flex items-center gap-1">
              <Cpu className="w-3 h-3" />
              Logic Truth Table Ready
            </span>
          )}
        </div>

        {/* Experiment Title */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider">
              Experiment Title
            </label>
            <button
              type="button"
              onClick={() => setExperimentTitle(buildDefaultTitle(components, activeExperimentTitle))}
              className="text-[10px] text-slate-400 hover:text-cyan-300 flex items-center gap-1 transition"
            >
              <RotateCcw className="w-3 h-3" />
              Auto-fill
            </button>
          </div>
          <input
            type="text"
            value={experimentTitle}
            onChange={(e) => setExperimentTitle(e.target.value)}
            placeholder="e.g., Ohm's Law & LED Current-Limiting Verification"
            className="w-full glass-input rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        {/* Student & Institution Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-300">Student Name</label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="e.g., Aarav Sharma"
              className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-300">Roll No. / Reg. ID</label>
            <input
              type="text"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
              placeholder="e.g., ECE-2026-042"
              className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-300">College / School Name</label>
            <input
              type="text"
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
              placeholder="e.g., National Institute of Technology"
              className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-300">Instructor / Faculty</label>
            <input
              type="text"
              value={instructorName}
              onChange={(e) => setInstructorName(e.target.value)}
              placeholder="e.g., Prof. Meera Verma"
              className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-300">Subject / Course</label>
            <input
              type="text"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="e.g., Basic Electronics Lab"
              className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-300">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        {/* Objective / Aim */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider">
              Objective / Aim
            </label>
            <button
              type="button"
              onClick={() => setObjective(buildDefaultObjective(components))}
              className="text-[10px] text-slate-400 hover:text-cyan-300 flex items-center gap-1 transition"
            >
              <Sparkles className="w-3 h-3" />
              Suggest from circuit
            </button>
          </div>
          <textarea
            rows={2}
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 resize-none"
          />
        </div>

        {/* BOM Currency & Optional Sections */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="p-3 rounded-2xl bg-slate-900/60 border border-white/10 space-y-2">
            <span className="text-[11px] font-bold text-white uppercase tracking-wider block">
              BOM Cost Currency
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setCurrency('INR')}
                className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                  currency === 'INR'
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/60'
                    : 'bg-slate-950 text-slate-400 border border-white/10 hover:text-white'
                }`}
              >
                <IndianRupee className="w-3.5 h-3.5" />
                <span>INR (₹)</span>
              </button>
              <button
                type="button"
                onClick={() => setCurrency('USD')}
                className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition ${
                  currency === 'USD'
                    ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-400/60'
                    : 'bg-slate-950 text-slate-400 border border-white/10 hover:text-white'
                }`}
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>USD ($)</span>
              </button>
            </div>
            <p className="text-[10px] text-slate-500 leading-snug">
              Student profile &amp; currency are remembered automatically on this device.
            </p>
          </div>

          <div className="p-3 rounded-2xl bg-slate-900/60 border border-white/10 space-y-1.5">
            <span className="text-[11px] font-bold text-white uppercase tracking-wider block mb-1">
              Include Sections
            </span>
            {[
              {
                label: 'Include 3D / Workbench Snapshot',
                checked: include3DSnapshot,
                onChange: setInclude3DSnapshot,
                icon: ImageIcon,
                disabled: false,
              },
              {
                label: 'Include Schematic Diagram',
                checked: includeSchematic,
                onChange: setIncludeSchematic,
                icon: FileText,
                disabled: false,
              },
              {
                label: hasLogicGates ? 'Include Truth Table' : 'Include Truth Table (No gates)',
                checked: hasLogicGates && includeTruthTable,
                onChange: setIncludeTruthTable,
                icon: Table,
                disabled: !hasLogicGates,
              },
              {
                label: 'Include Viva Voce Questions',
                checked: includeVivaQuestions,
                onChange: setIncludeVivaQuestions,
                icon: HelpCircle,
                disabled: false,
              },
              {
                label: 'Include Blank Observation Table',
                checked: includeBlankObservations,
                onChange: setIncludeBlankObservations,
                icon: ClipboardList,
                disabled: false,
              },
            ].map((opt, idx) => {
              const Icon = opt.icon;
              return (
                <label
                  key={idx}
                  className={`flex items-center gap-2 text-[11px] select-none ${
                    opt.disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer hover:text-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={opt.checked}
                    disabled={opt.disabled}
                    onChange={(e) => opt.onChange(e.target.checked)}
                    className="w-3.5 h-3.5 accent-cyan-400 rounded"
                  />
                  <Icon className="w-3 h-3 text-cyan-400 shrink-0" />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Status / Success / Error */}
        {errorText && (
          <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-300">
            {errorText}
          </div>
        )}
        {doneInfo && (
          <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Ready! Generated <strong>{doneInfo.pages}-page PDF</strong>: <code>{doneInfo.fileName}</code>
            </span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={handlePrintFallback}
            disabled={isGenerating}
            className="sm:w-auto px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-50"
          >
            <Printer className="w-4 h-4 text-sky-400" />
            <span>Print Fallback</span>
          </button>

          <button
            type="button"
            onClick={handleGeneratePdf}
            disabled={isGenerating || components.length === 0}
            className="flex-1 px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/25 transition active:scale-[0.98] disabled:opacity-60"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{statusLabel || 'Generating PDF...'}</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>Generate {estimatedPages}-Page PDF Lab Report</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
