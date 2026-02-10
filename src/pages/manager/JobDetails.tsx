// src/pages/manager/JobDetails.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  RotateCcw,
  Plus,
  X,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Download,
  File as FileGeneratorIcon,
  CheckCircle,
  Image as ImageIcon,
  File as FileIcon,
  Eye,
  Upload,
  Copy,
  Building2,
  Users,
  Shield,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Switch } from '../../components/ui/Switch';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import * as exifr from 'exifr';
import { jsPDF } from 'jspdf';
import imageCompression from 'browser-image-compression';
import autoTable from 'jspdf-autotable';
import type { JobSorCode } from '../manager/Liveboard';
import type { Database } from '../../lib/database.types';

/* -----------------------------------------------------------------------------
   THEME + PALETTE
----------------------------------------------------------------------------- */
const STYLE_ID = 'jobdetails-animations';

const getRootTheme = () => {
  if (typeof document === 'undefined') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  const root = document.documentElement;
  if (root.classList.contains('dark')) return 'dark';
  if (root.getAttribute('data-theme') === 'dark' || (root as any).dataset?.theme === 'dark') return 'dark';
  if (root.classList.contains('light')) return 'light';
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
};

const useThemeSync = () => {
  const [theme, setTheme] = useState(() => getRootTheme());

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => {
      const next = getRootTheme();
      setTheme((prev) => (prev === next ? prev : next));
    };
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });

    const media = typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;
    const onMedia = () => sync();
    media?.addEventListener('change', onMedia);

    const onStorage = (event: StorageEvent) => {
      if (event.key === 'hero-theme' || event.key === 'bento-theme') sync();
    };
    if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);

    return () => {
      observer.disconnect();
      media?.removeEventListener('change', onMedia);
      if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
    };
  }, []);

  return [theme, setTheme] as const;
};

/* -----------------------------------------------------------------------------
   ENHANCED MODALS
----------------------------------------------------------------------------- */
function EnhancedModal({
  isOpen,
  onClose,
  title,
  children,
  palette,
  maxWidth = 'max-w-2xl',
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  palette: any;
  maxWidth?: string;
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/80 z-[9999] p-4">
      <div className="h-full w-full flex items-center justify-center">
        <div
          className={`rounded-3xl w-full ${maxWidth} border ${palette.border} bg-black text-white flex flex-col max-h-[90vh]`}
        >
          {/* Header (fixed height) */}
          <div className={`flex items-center justify-between p-6 border-b ${palette.border} shrink-0`}>
            <h2 className="text-xl font-bold">{title}</h2>
            <button
              onClick={onClose}
              className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}
            >
              <X size={20} />
            </button>
          </div>
          {/* Body (scrolls) */}
          <div className="p-6 overflow-y-auto">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}


function ConfirmModal({
  isOpen,
  title = 'Are you sure?',
  message = 'Are you sure you want to do this?',
  confirmText = 'Yes',
  cancelText = 'No',
  onConfirm,
  onCancel,
  palette,
}: {
  isOpen: boolean;
  title?: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
  palette: any;
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[10000] p-4">
      <div className={`rounded-3xl w-full max-w-md border ${palette.border} bg-black text-white`}>
        <div className={`flex items-center justify-between p-6 border-b ${palette.border}`}>
          <h2 className="text-xl font-bold">{title}</h2>
          <button onClick={onCancel} className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}>
            <X size={20} />
          </button>
        </div>
        <div className="p-6 space-y-6">
          <p className="text-sm">{message}</p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={onCancel} className="hover:bg-white/5">
              {cancelText}
            </Button>
            <Button variant="primary" onClick={onConfirm} className="bg-red-600 hover:bg-red-500 text-white">
              {confirmText}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -----------------------------------------------------------------------------
   SHARED UI
----------------------------------------------------------------------------- */
const SectionCard: React.FC<{ palette: any; className?: string; children: React.ReactNode }> = ({
  palette,
  className = '',
  children,
}) => (
  <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card} ${className}`}>{children}</div>
);

/* -----------------------------------------------------------------------------
   TYPES
----------------------------------------------------------------------------- */
type Specification = Database['public']['Tables']['specification']['Row'] & {
  code_omitted?: OmitState;
};
type Job = Database['public']['Tables']['jobs']['Row'] & {
  jobs_teams?: Array<{ teams: { team_name: string } | null }> | null;
  completionjobdate?: string | null;
};
interface ScheduleLongRow {
  sor_code: string;
  full_description: string;
  unit: string;
  price: number;
  time: string;
  type_of_works: string;
  lithuanian_description: string;
}
type OmitState = 'N' | 'O';

interface SorModalForm {
  id?: string;
  sor_code: string;
  location: string;
  notes: string;
  manager_note: string;
  quantity: number;
  discountRate: number;
  rate: number;
  discount: number;
  total: number;
  description: string;
  type_of_works: string;
  unit: string;
  trukme: number;
  liet_aprasymas: string;
}

interface FileWithPreview {
  id: string;
  name: string;
  customName: string;
  type: string;
  size: number;
  uploadedAt: Date;
  url: string;
  file?: File;
  isUploading?: boolean;
}

interface ExtraWorkSubmission {
  id: string;
  job_id: string;
  operative_id?: string;
  team_id?: string | null;
  sor_code: string;
  quantity: number;
  location: string;
  note: string;
  submitted_at: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  approved_at?: string;
  reason?: string;
  original_spec_id?: string | null;
}

interface ExtraWorkAttachment {
  id: string;
  submission_id: string;
  image_url: string;
  uploaded_at: string;
}

interface ExtraWorkItem extends ExtraWorkSubmission {
  attachments: ExtraWorkAttachment[];
  schedule?: ScheduleLongRow;
  discount: number;
  total: number;
  rate: number;
  description: string;
  trukme: number;
  type_of_works: string;
  unit: string;
  liet_aprasymas: string;
}

/* -----------------------------------------------------------------------------
   HELPERS
----------------------------------------------------------------------------- */

const round = (n: number, dp = 2) => Number(Math.round(Number(n + 'e' + dp)) + 'e-' + dp);
/** Σ(trukme × quantity) over all rows where code_omitted ≠ 'O'; minutes → 8h-days; 2 dp. */
async function calculateDaysFromSpecs(jobId: string): Promise<string> {
  const { data, error } = await supabase
    .from('specification')
    .select('trukme, quantity, code_omitted')
    .eq('job_id', jobId);

  if (error) {
    console.error('calculateDaysFromSpecs', error);
    return '0.00';
  }
  if (!data?.length) return '0.00';

  const usable = data.filter((r) => r.code_omitted !== 'O');
  if (!usable.length) return '0.00';

  const totalMinutes = usable.reduce(
    (sum, r: { trukme: number | null; quantity: number | null }) =>
      sum + (r.trukme ?? 0) * (r.quantity ?? 0),
    0
  );
  const days = totalMinutes / 60 / 8;
  return days.toFixed(2);
}


// --- Debounce helper for inputs (no re-renders) ---
const useDebounce = (delay = 300) => {
  const t = useRef<number | null>(null);
  return (fn: () => void) => {
    if (t.current) window.clearTimeout(t.current);
    t.current = window.setTimeout(fn, delay);
  };
};

// --- Shared SOR lookup that tolerates partial typing ---
const lookupSor = async (
  raw: string,
  scheduleData: ScheduleLongRow[]
): Promise<{ code: string; row?: ScheduleLongRow }> => {
  const trimmed = raw.trim();
  if (!trimmed) return { code: trimmed };
  const code = normalizeSorCode(trimmed);
  let matched = findScheduleRow(code, scheduleData);
  if (!matched) {
    // Fallback single row fetch (silent; don't toast here)
    const { data } = await supabase
      .from<ScheduleLongRow>('schedule_long')
      .select('*')
      .eq('sor_code', code)
      .maybeSingle();
    matched = data ?? undefined;
  }
  return { code, row: matched };
};

const normalizeSorCode = (code: string) => {
  const t = code.trim();
  return /^\d{4}$/.test(t) ? '0' + t : t;
};

const findScheduleRow = (
  sorCode: string,
  scheduleData: ScheduleLongRow[]
): ScheduleLongRow | undefined => {
  const input = sorCode.toLowerCase().trim();
  let matched = scheduleData.find((r) => r.sor_code.trim().toLowerCase() === input);
  if (!matched) matched = scheduleData.find((r) => r.sor_code.trim().toLowerCase() === input + 'v');
  return matched;
};

const initialSorForm: SorModalForm = {
  sor_code: '',
  location: '',
  notes: '',
  manager_note: '',
  quantity: 0,
  discountRate: 6.5,
  rate: 0,
  discount: 0,
  total: 0,
  description: '',
  type_of_works: '',
  unit: '',
  trukme: 0,
  liet_aprasymas: '',
};

/* -----------------------------------------------------------------------------
   UPLOAD & PREVIEW MODALS
----------------------------------------------------------------------------- */
const UploadModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onUpload: (file: File, customName: string) => Promise<void>;
  selectedFile: File | null;
  palette: any;
}> = ({ isOpen, onClose, onUpload, selectedFile, palette }) => {
  const [customName, setCustomName] = useState(selectedFile?.name || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (selectedFile) setCustomName(selectedFile.name);
  }, [selectedFile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || !customName.trim()) return;
    setIsSubmitting(true);
    try {
      await onUpload(selectedFile, customName.trim());
      onClose();
    } catch {
      toast.error('Upload failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <EnhancedModal isOpen={isOpen} onClose={onClose} title="Upload File" palette={palette}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block text-sm font-medium">File Name</label>
        <input
          type="text"
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 caret-current`}
          required
        />
        {selectedFile && (
          <div className={`p-4 rounded-lg border ${palette.border} ${palette.card}`}>
            <p className="text-sm">Selected: {selectedFile.name}</p>
            <p className="text-sm">{(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
          </div>
        )}
        <div className="flex justify-end space-x-2">
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting} className="hover:bg-white/5">
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting || !customName.trim()}>
            {isSubmitting ? 'Uploading…' : 'Upload'}
          </Button>
        </div>
      </form>
    </EnhancedModal>
  );
};

const ImageLightbox: React.FC<{
  images: PhotoEntry[];
  currentIndex: number;
  onClose: () => void;
  onNext: () => void;
  onPrev: () => void;
  palette: any;
}> = ({ images, currentIndex, onClose, onNext, onPrev, palette }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') onPrev();
      else if (e.key === 'ArrowRight') onNext();
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onPrev, onNext, onClose]);

  if (!images.length || currentIndex < 0 || currentIndex >= images.length) return null;

  const current = images[currentIndex];

  return (
    <div 
      className="fixed inset-0 bg-black/95 flex items-center justify-center z-[10001]"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute top-4 right-4 p-2 text-white hover:bg-white/10 rounded-lg z-10"
      >
        <X size={24} />
      </button>

      {images.length > 1 && (
        <>
          <button
            onClick={(e) => { e.stopPropagation(); onPrev(); }}
            className="absolute left-4 top-1/2 -translate-y-1/2 p-3 text-white hover:bg-white/10 rounded-full z-10 bg-black/30"
            disabled={currentIndex === 0}
          >
            <ChevronLeft size={32} />
          </button>

          <button
            onClick={(e) => { e.stopPropagation(); onNext(); }}
            className="absolute right-4 top-1/2 -translate-y-1/2 p-3 text-white hover:bg-white/10 rounded-full z-10 bg-black/30"
            disabled={currentIndex === images.length - 1}
          >
            <ChevronRight size={32} />
          </button>
        </>
      )}

      <div 
        className="max-w-[90vw] max-h-[90vh] flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={current.url}
          alt={`Image ${currentIndex + 1}`}
          className="max-w-full max-h-[90vh] object-contain"
        />
      </div>

      {images.length > 1 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white text-sm bg-black/50 px-4 py-2 rounded-full">
          {currentIndex + 1} / {images.length}
        </div>
      )}
    </div>
  );
};

const PreviewModal: React.FC<{ file: FileWithPreview | null; onClose: () => void; palette: any }> = ({
  file,
  onClose,
  palette,
}) => {
  if (!file) return null;
  return (
    <EnhancedModal isOpen={!!file} onClose={onClose} title={file.customName} palette={palette} maxWidth="max-w-4xl">
      <div className="cursor-pointer" onClick={() => window.open(file.url, '_blank')}>
        {file.type.startsWith('image/') ? (
          <img src={file.url} alt={file.name} className="max-w-full h-auto rounded-lg" />
        ) : (
          <iframe src={file.url} className="w-full h-[500px]" title={file.name} />
        )}
      </div>
    </EnhancedModal>
  );
};

/* ----------------------------------------------------------------------------- 
   THUMBNAIL
----------------------------------------------------------------------------- */
const Thumbnail = ({
  src,
  alt,
  onClick,
}: {
  src: string;
  alt: string;
  onClick?: () => void;
}) => {
  const [ok, setOk] = useState(true);

  // Fallback (no border)
  if (!src || !ok) {
    return (
      <div className="w-48 h-48 flex items-center justify-center m-1 rounded-lg bg-black/20">
        <span className="text-xs text-white/70">Not Uploaded</span>
      </div>
    );
  }

  return (
    <div
      onClick={onClick}
      className="relative w-48 h-48 m-1 cursor-pointer hover:opacity-80 transition-opacity"
    >
      <img
        src={src}
        alt={alt}
        onError={() => setOk(false)}
        className="object-cover w-full h-full rounded-lg"
      />
    </div>
  );
};



/* -----------------------------------------------------------------------------
   DURING PREVIEW IMAGE COMPONENT
----------------------------------------------------------------------------- */
const DuringPreviewImage: React.FC<{
  file: File;
  index: number;
  onRemove: (index: number) => void;
}> = ({ file, index, onRemove }) => {
  const [previewUrl, setPreviewUrl] = useState<string>('');
  
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);
  
  return (
    <div className="relative w-24 h-24 bg-black/20 rounded overflow-hidden">
      {previewUrl ? (
        <img
          src={previewUrl}
          alt={`Preview ${index + 1}`}
          className="object-cover w-full h-full"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-xs">
          Loading...
        </div>
      )}
      <button
        onClick={() => onRemove(index)}
        className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-sm hover:bg-red-600 z-10"
      >
        ×
      </button>
    </div>
  );
};


/* -----------------------------------------------------------------------------
   MAIN COMPONENT
----------------------------------------------------------------------------- */
export function JobDetails() {
  const { job_id } = useParams<{ job_id: string }>();
  const navigate = useNavigate();

  const [theme] = useThemeSync();
  const [showPrices, setShowPrices] = useState(true);
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  const palette = useMemo(
    () =>
      theme === 'dark'
        ? {
            text: 'text-white',
            subtle: 'text-white/60',
            border: 'border-white/12',
            card: 'bg-white/6',
            accent: 'bg-white/12',
            glow: 'rgba(255,255,255,0.14)',
          }
        : {
            text: 'text-neutral-950',
            subtle: 'text-neutral-600',
            border: 'border-neutral-200/80',
            card: 'bg-neutral-100/80',
            accent: 'bg-neutral-100',
            glow: 'rgba(17,17,17,0.08)',
          },
    [theme]
  );

  // Mount animation CSS once
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.innerHTML = `
      @keyframes hero3-intro {
        0% { opacity: 0; transform: translate3d(0, 64px, 0) scale(0.98); filter: blur(12px); }
        60% { filter: blur(0); }
        100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0); }
      }
    `;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);


  // Reveal on view
  useEffect(() => {
    if (!sectionRef.current || typeof window === 'undefined') {
      setVisible(true);
      return;
    }
    const node = sectionRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
          }
        });
      },
      { threshold: 0.2 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // ========== ALL ORIGINAL STATE & LOGIC (PRESERVED) ==========
const debounce = useDebounce(300);
const [sorLookupMsg, setSorLookupMsg] = useState<string>('');
const [amendLookupMsg, setAmendLookupMsg] = useState<string>('');
const [extraLookupMsg, setExtraLookupMsg] = useState<string>('');
const [showSorSuggestions, setShowSorSuggestions] = useState(false);
const [sorCodeSuggestions, setSorCodeSuggestions] = useState<ScheduleLongRow[]>([]);
const [amendSorSuggestions, setAmendSorSuggestions] = useState<ScheduleLongRow[]>([]);
const [showAmendSuggestions, setShowAmendSuggestions] = useState(false);
const [extraSorSuggestions, setExtraSorSuggestions] = useState<ScheduleLongRow[]>([]);
const [showExtraSuggestions, setShowExtraSuggestions] = useState(false);
  const copyText = (label: string, value?: string | null) => {
    if (!value) {
      toast.error(`No ${label} to copy`);
      return;
    }
    navigator.clipboard.writeText(String(value)).then(
      () => toast.success(`${label} copied`),
      () => toast.error('Copy failed')
    );
  };

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [job, setJob] = useState<Job | null>(null);
  const jobYear = job ? String(new Date(job.start_date).getFullYear()) : '';
  const jobMonth = job ? String(new Date(job.start_date).getMonth() + 1).padStart(2, '0') : '';
  const [specs, setSpecs] = useState<Specification[]>([]);
  const [scheduleData, setScheduleData] = useState<ScheduleLongRow[]>([]);
  const [refreshingPhotos, setRefreshingPhotos] = useState<Set<string>>(new Set());

  const loadScheduleData = async () => {
    try {
      let all: ScheduleLongRow[] = [];
      let from = 0;
      const CHUNK = 1000;
      while (true) {
        const { data, error } = await supabase
          .from<ScheduleLongRow>('schedule_long')
          .select('*')
          .order('sor_code', { ascending: true })
          .range(from, from + CHUNK - 1);
        if (error) throw error;
        if (!data || data.length === 0) break;
        all = all.concat(data);
        if (data.length < CHUNK) break;
        from += CHUNK;
      }
      setScheduleData(all);
    } catch (err) {
      console.error('Failed to load schedule data:', err);
      toast.error('Failed to load schedule data');
    }
  };

  const fetchAssignedTeams = async () => {
    try {
      const { data, error } = await supabase
        .from('sor_code_assignments')
        .select('teams ( team_name )')
        .eq('job_id', job_id);

      if (error) throw error;
      const names = (data ?? []).map((r) => r.teams?.team_name).filter(Boolean) as string[];
      const unique = Array.from(new Set(names));
      setAssignedTeams(unique);
    } catch (err) {
      console.error('Error fetching assigned teams:', err);
      setAssignedTeams([]);
    }
  };

  const [assignedTeams, setAssignedTeams] = useState<string[]>([]);
  const [showAssignTeamsModal, setShowAssignTeamsModal] = useState(false);
const [teamCategoryView, setTeamCategoryView] = useState<'rsc' | 'subcontractor' | 'electric' | null>(null);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showResumeModal, setShowResumeModal] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);
  const [isResuming, setIsResuming] = useState(false);

  const handleCompleteJob = async () => {
    if (!job) return;
    try {
      setIsCompleting(true);
      await supabase.from('sor_code_assignments').delete().eq('job_id', job.id);
      await supabase.from('liveboard').delete().eq('job_id', job.id);
      const today = new Date().toISOString().split('T')[0];
      const { error } = await supabase.from('jobs').update({ completionjobdate: today, status: 'completed' }).eq('id', job.id);
      if (error) throw error;
      setJob((prev) => (prev ? { ...prev, completionjobdate: today } : prev));
      toast.success('Job marked as completed!');
      setShowCompleteModal(false);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message ?? 'Failed to complete job');
    } finally {
      setIsCompleting(false);
    }
  };

const handleUndoAmendedCode = async (specId: string) => {
  try {
    const origSpec = specs.find((s) => s.id === specId);
    if (!origSpec) {
      toast.error('Original spec not found');
      return;
    }
    
    const restoredTotal = origSpec.quantity * (origSpec.rate + origSpec.discount);
    
    const { error } = await supabase
      .from('specification')
      .update({ code_omitted: null, total: restoredTotal })
      .eq('id', specId);
    if (error) throw error;
    
    setSpecs((prevSpecs) =>
      prevSpecs.map((s) => (s.id === specId ? { ...s, code_omitted: null, total: restoredTotal } : s))
    );
    
    const newSpecs = specs.map((s) => (s.id === specId ? { ...s, code_omitted: null, total: restoredTotal } : s));
    await recalcAndUpdateJobTotals(newSpecs);
    
    toast.success('Amended code restored');
  } catch (err: any) {
    console.error('Failed to undo amended code:', err);
    toast.error(err.message || 'Could not undo amended code');
  }
};

  const handleResumeJob = async () => {
    if (!job) return;
    try {
      setIsResuming(true);
      const { error: liveErr } = await supabase
        .from('liveboard')
        .insert({ job_id: job.id, team_id: null, status: 'pending' })
        .select()
        .maybeSingle();
      if (liveErr && (liveErr as any).code !== '23505') throw liveErr;
      const { error: jobErr } = await supabase.from('jobs').update({ completionjobdate: null, status: 'pending' }).eq('id', job.id);
      if (jobErr) throw jobErr;
      setJob((prev) => (prev ? { ...prev, completionjobdate: null, status: 'pending' } : prev));
      toast.success('Job resumed and moved back to Liveboard!');
      setShowResumeModal(false);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message ?? 'Failed to resume job');
    } finally {
      setIsResuming(false);
    }
  };

  const saveTeamAssignments = async () => {
    if (!job) return;
    const jobId = job.id;
    await supabase.from('sor_code_assignments').delete().eq('job_id', jobId);
    const rows = Object.entries(teamSorAssignments).flatMap(([teamId, specIds]) =>
      specIds.map((specId) => ({
        job_id: jobId,
        team_id: teamId,
        spec_id: specId,
        sor_code: jobSorCodes.find((c) => c.id === specId)?.sor_code || '',
      }))
    );
    if (rows.length) await supabase.from('sor_code_assignments').insert(rows);

    try {
      const { data: jobData, error: fetchErr } = await supabase.from('jobs').select('all_teams').eq('id', jobId).single();
      if (fetchErr) throw fetchErr;
      const existingArray = jobData?.all_teams ? jobData.all_teams.split(',').map((t) => t.trim()) : [];
      const currentTeamIds = Object.entries(teamSorAssignments)
        .filter(([, specs]) => specs.length > 0)
        .map(([teamId]) => teamId);
      const currentNames = teamsList.filter((t) => currentTeamIds.includes(t.id)).map((t) => t.team_name);
      const merged = Array.from(new Set([...existingArray, ...currentNames]));
      const allTeamsString = merged.join(', ');
      const { error: updateErr } = await supabase.from('jobs').update({ all_teams: allTeamsString }).eq('id', jobId);
      if (updateErr) throw updateErr;
    } catch (err) {
      console.error('Failed to update jobs.all_teams:', err);
      toast.error('Failed to update assigned-teams on job');
    }

    const anyAssigned = Object.values(teamSorAssignments).some((ids) => ids.length > 0);
    if (anyAssigned) {
      const { data: lbRow, error: lbErr } = await supabase.from('liveboard').select('op_start').eq('job_id', jobId).single();
      if (!lbErr && !lbRow?.op_start) {
        const today = new Date().toISOString().split('T')[0];
        await supabase.from('liveboard').update({ op_start: today }).eq('job_id', jobId);
      }
    }

    toast.success('Assignments updated!');
    setShowAssignTeamsModal(false);
    fetchAssignedTeams();
  };

  const [jobSorCodes, setJobSorCodes] = useState<JobSorCode[]>([]);
  const [teamSorAssignments, setTeamSorAssignments] = useState<Record<string, string[]>>({});
  const [collapsedTeams, setCollapsedTeams] = useState<Record<string, boolean>>({});

  const loadJobSorCodes = async (jobId: string) => {
    const { data, error } = await supabase
      .from('specification')
      .select('id, sor_code, location, code_number, code_omitted')
      .eq('job_id', jobId);
    if (error) {
      console.error('loadJobSorCodes', error);
      return;
    }
    const usable = (data || []).filter((row) => row.code_omitted !== 'O');
    setJobSorCodes(usable);
  };

  const loadTeamSorAssignments = async (jobId: string) => {
    const { data, error } = await supabase.from('sor_code_assignments').select('team_id, spec_id').eq('job_id', jobId);
    if (!error && data) {
      const map: Record<string, string[]> = {};
      data.forEach((r) => {
        if (r.team_id && r.spec_id) {
          map[r.team_id] ||= [];
          map[r.team_id].push(r.spec_id);
        }
      });
      setTeamSorAssignments(map);
    }
  };

  useEffect(() => {
    if (job) {
      loadJobSorCodes(job.id);
      loadTeamSorAssignments(job.id);
    }
  }, [job, specs]);

  const [activeTab, setActiveTab] = useState<'details' | 'codes' | 'documents' | 'photos' | 'notes'>('details');
  const [expandedRowsCodes, setExpandedRowsCodes] = useState<Set<string>>(new Set());
const [expandedRowsPhotos, setExpandedRowsPhotos] = useState<Set<string>>(new Set());

const toggleRowExpandCodes = (id: string) => {
  setExpandedRowsCodes((prev) => {
    const next = new Set(prev);
    if (next.has(id)) {
      next.delete(id);
    } else {
      if (next.size >= 3) {
        const oldest = next.values().next().value;
        next.delete(oldest);
      }
      next.add(id);
    }
    return next;
  });
};

const toggleRowExpandPhotos = (id: string) => {
  setExpandedRowsPhotos((prev) => {
    const next = new Set(prev);
    if (next.has(id)) {
      next.delete(id);
    } else {
      if (next.size >= 3) {
        const oldest = next.values().next().value;
        next.delete(oldest);
      }
      next.add(id);
    }
    return next;
  });
};

  interface PhotoEntry {
    url: string;
    path: string;
  }
  const [photos, setPhotos] = useState<
    Record<
      string,
      {
        before: PhotoEntry[];
        during: PhotoEntry[];
        afterNear: PhotoEntry[];
        afterFar: PhotoEntry[];
      }
    >
  >({});
  const [photoRefreshKey, setPhotoRefreshKey] = useState(() => Date.now());
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImages, setLightboxImages] = useState<PhotoEntry[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  const [showImageUploadModal, setShowImageUploadModal] = useState(false);
  const [uploadInfo, setUploadInfo] = useState<{
    specId: string;
    type: 'before' | 'during' | 'afterNear' | 'afterFar';
  } | null>(null);
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [duringUploadFiles, setDuringUploadFiles] = useState<File[]>([]);
const [showDuringPreviewModal, setShowDuringPreviewModal] = useState(false);
const [uploadProgress, setUploadProgress] = useState<{
  current: number;
  total: number;
  failed: Array<{ file: File; error: string }>;
} | null>(null);
const [showUploadProgressModal, setShowUploadProgressModal] = useState(false);
const [showUploadResultModal, setShowUploadResultModal] = useState(false);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteInfo, setDeleteInfo] = useState<{
    specId: string;
    type: 'before' | 'during' | 'afterNear' | 'afterFar';
    url: string;
    path: string;
  } | null>(null);

  const openLightbox = (images: PhotoEntry[], startIndex: number) => {
    setLightboxImages(images);
    setLightboxIndex(startIndex);
    setLightboxOpen(true);
  };

  const closeLightbox = () => {
    setLightboxOpen(false);
  };

  const nextImage = () => {
    setLightboxIndex((prev) => Math.min(prev + 1, lightboxImages.length - 1));
  };

  const prevImage = () => {
    setLightboxIndex((prev) => Math.max(prev - 1, 0));
  };
  const openDeleteModal = (specId: string, type: 'before' | 'during' | 'afterNear' | 'afterFar', photo: PhotoEntry) => {
    setDeleteInfo({ specId, type, url: photo.url, path: photo.path });
    setShowDeleteModal(true);
  };
  const cancelDelete = () => {
    setShowDeleteModal(false);
    setDeleteInfo(null);
  };
  const confirmDelete = async () => {
    if (!deleteInfo) return;
    const toastId = toast.loading('Deleting image…');
    const fileKey = deleteInfo.path;
    const { data, error } = await supabase.storage.from('job-images').remove([fileKey]);
    if (error) {
      console.error('Delete failed:', error);
      toast.error(`Delete failed: ${error.message}`, { id: toastId });
    } else if (!data || data.length === 0) {
      console.error('No file was deleted. Tried:', fileKey);
      toast.error(`No file deleted. Path "${fileKey}" may not exist.`, { id: toastId });
    } else {
      setPhotoRefreshKey(Date.now());
      toast.success('Image deleted!', { id: toastId });
    }
    cancelDelete();
  };

const openUploadModal = (specId: string, type: 'before' | 'during' | 'afterNear' | 'afterFar') => {
  setUploadInfo({ specId, type });
  setSelectedImageFile(null); // Reset file selection
  setShowImageUploadModal(true);
};
  const cancelUpload = () => {
    setShowImageUploadModal(false);
    setUploadInfo(null);
    setSelectedImageFile(null);
  };
const confirmUpload = async () => {
  if (!uploadInfo || !selectedImageFile || !job) return;
  
  const toastId = toast.loading('Uploading image…');
  
  try {
    const { specId, type } = uploadInfo;
    
    // Compress image
    let fileToUpload = selectedImageFile;
    try {
      fileToUpload = await imageCompression(selectedImageFile, {
        maxSizeMB: 0.8,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
      });
    } catch (compressionError) {
      console.warn('Compression failed, uploading original:', compressionError);
    }
    
    const folder = `${jobYear}/${jobMonth}/${job.type}/${job.id}/specification/${specId}/${type}`;
    const { data: existing } = await supabase.storage.from('job-images').list(folder, { limit: 1000 });
    const idxList = (existing || []).map((f) => {
      const m = f.name.match(/-[0]*(\d+)\.[^.]+$/);
      return m ? parseInt(m[1], 10) : 0;
    });
    const nextIdx = Math.max(0, ...idxList) + 1;
    const ext = selectedImageFile.name.split('.').pop();
    const fileName = `${type}-${nextIdx}.${ext}`;
    const fullPath = `${folder}/${fileName}`;
    
    const { error } = await supabase.storage
      .from('job-images')
      .upload(fullPath, fileToUpload, { cacheControl: '3600', upsert: false });
    
    if (error) throw error;
    
    toast.success('Image uploaded!', { id: toastId });

    const payload: any = {};
    if (type === 'before') payload.before_pics = true;
    else if (type === 'during') payload.during_pics = true;
    else if (type === 'afterNear') payload.after_near_pics = true;
    else if (type === 'afterFar') payload.after_far_pics = true;

    await supabase.from('specification').update(payload).eq('id', specId);

    if (type === 'afterNear' || type === 'afterFar') {
      const { data: srow } = await supabase
        .from('specification')
        .select('after_near_pics, after_far_pics')
        .eq('id', specId)
        .single();
      if (srow?.after_near_pics && srow?.after_far_pics) {
        await supabase.from('specification').update({ after_pics: true }).eq('id', specId);
      }
    }

    setPhotoRefreshKey(Date.now());
    cancelUpload();
  } catch (error: any) {
    console.error('Upload error:', error);
    toast.error(error.message || 'Upload failed', { id: toastId });
  }
};

// Replace the entire handleBatchDuringUpload function starting at line ~1123
const handleBatchDuringUpload = async (files: File[]) => {
  if (!uploadInfo || !job) return;
  const { specId } = uploadInfo;
  
  setUploadProgress({ current: 0, total: files.length, failed: [] });
  setShowUploadProgressModal(true);

  const compressionOptions = {
    maxSizeMB: 0.8,
    maxWidthOrHeight: 1920,
    useWebWorker: true,
  };

  // ✅ REDUCED: Even lower concurrency
  const MAX_CONCURRENCY = 1; // Changed from 2
  const BATCH_SIZE = 5; // Changed from 10
  const DELAY_BETWEEN_BATCHES = 1000; // Changed from 500ms

  // Compress files in smaller batches with longer delays
  const compressedFiles: { file: File; originalIndex: number }[] = [];
  for (let i = 0; i < files.length; i += BATCH_SIZE) {
    const batch = files.slice(i, i + BATCH_SIZE);
    const compressionPromises = batch.map(async (file, batchIndex) => {
      try {
        const compressed = await imageCompression(file, compressionOptions);
        return { file: compressed, originalIndex: i + batchIndex };
      } catch (error) {
        console.warn(`Compression failed for file ${i + batchIndex}, using original:`, error);
        return { file, originalIndex: i + batchIndex };
      }
    });
    const batchResults = await Promise.all(compressionPromises);
    compressedFiles.push(...batchResults);
    
    // ✅ INCREASED: Longer delay between compression batches
    if (i + BATCH_SIZE < files.length) {
      await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES));
    }
  }

  const folder = `${jobYear}/${jobMonth}/${job.type}/${job.id}/specification/${specId}/during`;
  
  // Get existing files
  const { data: existing } = await supabase.storage.from('job-images').list(folder, { limit: 1000 });
  const idxList = (existing || []).map((f) => {
    const m = f.name.match(/during-(\d+)\./);
    return m ? parseInt(m[1], 10) : 0;
  });
  let nextIdx = Math.max(0, ...idxList) + 1;

  // ✅ SEQUENTIAL UPLOAD: Process one at a time
  const failed: Array<{ file: File; error: string }> = [];
  
  for (let i = 0; i < compressedFiles.length; i++) {
    const { file } = compressedFiles[i];
    const currentIdx = nextIdx++;
    
    try {
      const ext = file.name.split('.').pop() ?? 'jpg';
      const fileName = `during-${currentIdx}.${ext}`;
      const fullPath = `${folder}/${fileName}`;
      
      // ✅ Add delay between uploads
      if (i > 0) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      const { error } = await supabase.storage
        .from('job-images')
        .upload(fullPath, file, { cacheControl: '3600', upsert: false });
      
      if (error) throw error;
      
      setUploadProgress(prev => prev ? { ...prev, current: prev.current + 1 } : null);
    } catch (error: any) {
      console.error(`Failed to upload file ${i}:`, error);
      failed.push({ file, error: error?.message || 'Upload failed' });
      setUploadProgress(prev => prev ? { ...prev, current: prev.current + 1, failed: [...prev.failed, { file, error: error?.message || 'Upload failed' }] } : null);
    }
  }

  // Update specification flags
  await supabase.from('specification').update({ during_pics: true }).eq('id', specId);

  setShowUploadProgressModal(false);
  setShowUploadResultModal(true);
  setDuringUploadFiles([]);
  setUploadInfo(null);
  setPhotoRefreshKey(Date.now());
};

  const [teamsList, setTeamsList] = useState<Array<{ id: string; team_name: string; team_type?: string }>>([]);
  useEffect(() => {
supabase.from('teams').select('id, team_name, team_type')
    .order('team_name', { ascending: true })   // 🔹 sort alphabetically
    .then(({ data, error }) => {
      if (!error && data) setTeamsList(data);
    });
}, []);


  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] || null;
    setSelectedImageFile(f);
  };

  const [documentFiles, setDocumentFiles] = useState<FileWithPreview[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedDocFile, setSelectedDocFile] = useState<File | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [previewFile, setPreviewFile] = useState<FileWithPreview | null>(null);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);

  const [showEditEndDate, setShowEditEndDate] = useState(false);
  const [endDateValue, setEndDateValue] = useState('');
  const [showEditStartDate, setShowEditStartDate] = useState(false);
  const [startDateValue, setStartDateValue] = useState('');
  const [showEditJobNumber, setShowEditJobNumber] = useState(false);
  const [jobNumberValue, setJobNumberValue] = useState('');
  const [showEditAddress, setShowEditAddress] = useState(false);
  const [addressValue, setAddressValue] = useState('');
  const [showEditKeysafe, setShowEditKeysafe] = useState(false);
  const [keysafeValue, setKeysafeValue] = useState('');
  const [showEditSurveyor, setShowEditSurveyor] = useState(false);
  const [surveyorValue, setSurveyorValue] = useState('');
  const [showEditAdditionalInfo, setShowEditAdditionalInfo] = useState(false);
  const [additionalInfoValue, setAdditionalInfoValue] = useState('');
  const [daysOfWork, setDaysOfWork] = useState<string>('0.00');

  const [editingSpec, setEditingSpec] = useState<Specification | null>(null);
  const [editedManagerNote, setEditedManagerNote] = useState('');
  const [showManagerNoteModal, setShowManagerNoteModal] = useState(false);

  const [showSpecUpload, setShowSpecUpload] = useState(false);

  const [showAmendModal, setShowAmendModal] = useState(false);
  const [amendTarget, setAmendTarget] = useState<Specification | null>(null);
  const [amendForm, setAmendForm] = useState<{
    mode: 'remove' | 'replace';
    replacement: SorModalForm;
    note: string;
  }>({
    mode: 'remove',
    replacement: initialSorForm,
    note: '',
  });
useEffect(() => {
  if (!amendTarget) return;
  setAmendForm((f) => ({
    ...f,
    replacement: {
      ...initialSorForm,
      sor_code: amendTarget.sor_code,
      location: amendTarget.location,
      notes: amendTarget.notes || '',
      quantity: amendTarget.quantity,
      discountRate: amendTarget.rate > 0 ? round((amendTarget.discount / amendTarget.rate) * 100, 2) : 6.5,
      rate: amendTarget.rate,
      discount: amendTarget.discount,
      total: amendTarget.total,
      description: amendTarget.description,
      type_of_works: amendTarget.type_of_works,
      unit: amendTarget.unit,
      trukme: amendTarget.trukme,
      liet_aprasymas: amendTarget.liet_aprasymas,
    },
    note: '',
  }));
}, [amendTarget]);


  const [showSorModal, setShowSorModal] = useState(false);
  const [sorMode, setSorMode] = useState<'add' | 'edit'>('add');
  const [sorForm, setSorForm] = useState<SorModalForm>(initialSorForm);
  const [isSorFormValid, setIsSorFormValid] = useState(false);

  const [extraWorks, setExtraWorks] = useState<ExtraWorkItem[]>([]);
  const pendingExtras = extraWorks.filter((e) => e.status.toLowerCase() === 'pending');
  const approvedExtras = extraWorks.filter((e) => e.status === 'Approved');
  const rejectedExtras = extraWorks.filter((e) => e.status === 'Rejected');
  const amendedSpecs = specs.filter((s) => s.code_omitted === 'O');

  const [expandedAmendedRows, setExpandedAmendedRows] = useState<Set<string>>(new Set());
  const replacementsMap: Record<string, Specification> = {};
  amendedSpecs.forEach((orig) => {
    const marker = `${orig.sor_code.trim()} × ${orig.quantity} to be replaced by`;
    const rep = specs.find((s) => s.notes?.trim().toLowerCase().startsWith(marker.toLowerCase()));
    if (rep) replacementsMap[orig.id] = rep;
  });
  const toggleAmendedRow = (id: string) => {
    setExpandedAmendedRows((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const [expandedRowsExtra, setExpandedRowsExtra] = useState<Set<string>>(new Set());
  const [editingExtraWork, setEditingExtraWork] = useState<ExtraWorkItem | null>(null);
  const [showExtraWorkModal, setShowExtraWorkModal] = useState(false);

  const fetchJobData = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data: jobData, error: jobError } = await supabase
        .from('jobs')
        .select(`*, jobs_teams ( teams ( team_name ) )`)
        .eq('id', job_id)
        .maybeSingle();
      if (jobError) throw jobError;
      if (!jobData) throw new Error(`No job found with ID ${job_id}`);
      setJob(jobData);
      setJobNumberValue(jobData.job_number);
      setAddressValue(jobData.address);
      setKeysafeValue(jobData.keysafe_code ?? '');
      setSurveyorValue(jobData.surveyor ?? '');
      setAdditionalInfoValue(jobData.additional_info ?? '');

      await fetchAssignedTeams();

const { data: specData, error: specError } = await supabase.from('specification').select('*').eq('job_id', job_id);
if (specError) throw specError;
setSpecs(specData || []);

// Calculate days of work
const days = await calculateDaysFromSpecs(job_id);
setDaysOfWork(days);

      const initialChecks: Record<string, string> = {};
      (specData || []).forEach((r) => {
        if (r.checked) initialChecks[r.id] = r.checked;
      });
      setCheckedRows(initialChecks);
    } catch (err: any) {
      setError(err.message || 'Failed to fetch job data');
    } finally {
      setLoading(false);
    }
  };

  const fetchExtraWorks = async () => {
    try {
      const { data: submissions, error: subError } = await supabase
        .from('extra_work_submissions')
        .select('*')
        .eq('job_id', job_id)
        .order('submitted_at', { ascending: false });
      if (subError) throw subError;
      if (!submissions) {
        setExtraWorks([]);
        return;
      }
      const newExtraWorks: ExtraWorkItem[] = [];
      for (const sub of submissions) {
        const { data: attachData, error: attachErr } = await supabase
          .from('extra_work_attachments')
          .select('*')
          .eq('submission_id', sub.id);
        if (attachErr) throw attachErr;

        const attachments = (attachData || []).map((att) => {
          const { data: publicData } = supabase.storage.from('job-images').getPublicUrl(att.image_url);
          return { ...att, image_url: publicData?.publicUrl ?? att.image_url };
        });

        const code = normalizeSorCode(sub.sor_code);
        const scheduleMatch = findScheduleRow(code, scheduleData);
        const EXTRA_DISCOUNT_RATE = 0.065;
        let discount = 0,
          total = 0;
        if (scheduleMatch) {
          const base = scheduleMatch.price || 0;
          discount = base * EXTRA_DISCOUNT_RATE;
          total = sub.quantity * (base + discount);
        }
        const rawStatus = String(sub.status || '').trim().toLowerCase();
        const normalizedStatus = rawStatus === 'approved' ? 'Approved' : rawStatus === 'rejected' ? 'Rejected' : 'Pending';

        newExtraWorks.push({
          ...sub,
          status: normalizedStatus,
          attachments,
          schedule: scheduleMatch,
          discount,
          total,
        });
      }
      setExtraWorks(newExtraWorks);
    } catch (err) {
      console.error('Error fetching extra works:', err);
      toast.error('Failed to load extra works');
    }
  };

  useEffect(() => {
    if (!job_id) return;
    const init = async () => {
      setLoading(true);
      setError(null);
      try {
        await loadScheduleData();
        await fetchJobData();
      } catch (err: any) {
        console.error(err);
        setError(err.message || 'Failed to load data');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [job_id]);

  useEffect(() => {
    if (activeTab === 'notes' && scheduleData.length > 0) {
      fetchExtraWorks();
    }
  }, [activeTab, scheduleData]);

  const recalcAndUpdateJobTotals = async (currentSpecs: Specification[]) => {
    if (!job) return;
    try {
      const sum = currentSpecs.reduce((acc, s) => acc + s.total, 0);
      const vat = sum * 0.2;
      const grand = sum + vat;
      const { data: updatedJob, error } = await supabase
        .from('jobs')
        .update({ price: sum, vat, grand_total: grand })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) {
        setJob(updatedJob as Job);
        setJobNumberValue((updatedJob as Job).job_number);
        setAddressValue((updatedJob as Job).address);
      }
    } catch (err) {
      console.error('Error recalculating job totals:', err);
      toast.error('Failed to update job totals');
    }
    // Recalculate days
const days = await calculateDaysFromSpecs(job.id);
setDaysOfWork(days);
  };

  const [checkedRows, setCheckedRows] = useState<Record<string, string>>({});
  const [currentUserName, setCurrentUserName] = useState<string>('');

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data, error }) => {
      if (error || !data.user) return;
      const { data: profile } = await supabase.from('users').select('name').eq('id', data.user.id).single();
      if (profile?.name) setCurrentUserName(profile.name);
    });
  }, []);

  useEffect(() => {
    if (activeTab !== 'documents' || !job) return;
    (async () => {
      setIsLoadingDocs(true);
      try {
        const prefix = `${jobYear}/${jobMonth}/${job!.type}/${job!.id}/files/`;
        const { data: list } = await supabase.storage.from('job-images').list(prefix);
        if (!list) {
          setDocumentFiles([]);
          return;
        }
        const files = await Promise.all(
          list.map(async (f) => {
            const { data: urlData } = await supabase.storage.from('job-images').getPublicUrl(prefix + f.name);
            return {
              id: f.id,
              name: f.name,
              customName: f.name,
              type: f.metadata?.mimetype || 'application/octet-stream',
              size: f.metadata?.size || 0,
              uploadedAt: f.created_at ? new Date(f.created_at) : new Date(),
              url: urlData.publicUrl,
            } as FileWithPreview;
          })
        );
        setDocumentFiles(files);
      } catch (e) {
        console.error(e);
        toast.error('Failed to load files');
      } finally {
        setIsLoadingDocs(false);
      }
    })();
  }, [activeTab, job, jobYear, jobMonth]);

  const prevPhotoRefreshKey = useRef<number>(photoRefreshKey);
  const photoRefreshKeyChanged = photoRefreshKey !== prevPhotoRefreshKey.current;
  useEffect(() => {
    prevPhotoRefreshKey.current = photoRefreshKey;
  }, [photoRefreshKey]);

useEffect(() => {
  let cancelled = false;
  
  const loadPhotos = async () => {
    const specsToLoad = Array.from(expandedRowsPhotos);
    
    if (specsToLoad.length === 0 || !job) return;
    
    const loadType = async (specId: string, type: 'before' | 'during' | 'afterNear' | 'afterFar') => {
      if (cancelled) return [];
      
      const folder = `${jobYear}/${jobMonth}/${job.type}/${job.id}/specification/${specId}/${type}`;
      
      try {
        const { data: list, error } = await supabase.storage
          .from('job-images')
          .list(folder, { limit: 100 });
        
        if (error) throw error;
        
        return (list || []).map((f) => {
          const fullPath = `${folder}/${f.name}`;
          const { data: urlD } = supabase.storage
            .from('job-images')
            .getPublicUrl(fullPath);
          
          return {
            url: urlD.publicUrl + `?t=${photoRefreshKey}`,
            path: fullPath,
          };
        });
      } catch (error) {
        console.error(`Failed to load ${type} photos for ${specId}:`, error);
        return [];
      }
    };
    
    // ✅ Process 2 specs at a time with 200ms stagger
    const BATCH_SIZE = 2;
    const STAGGER_DELAY = 200;
    
    for (let i = 0; i < specsToLoad.length; i += BATCH_SIZE) {
      if (cancelled) break;
      
      const batch = specsToLoad.slice(i, i + BATCH_SIZE);
      
      // Load this batch in parallel
      await Promise.all(
        batch.map(async (specId, index) => {
          // Stagger requests within the batch
          await new Promise(resolve => setTimeout(resolve, index * STAGGER_DELAY));
          
          if (cancelled) return;
          
          // Load all 4 types in parallel for this spec
          const [before, during, afterNear, afterFar] = await Promise.all([
            loadType(specId, 'before'),
            loadType(specId, 'during'),
            loadType(specId, 'afterNear'),
            loadType(specId, 'afterFar'),
          ]);
          
          if (!cancelled) {
            setPhotos((p) => ({ 
              ...p, 
              [specId]: { before, during, afterNear, afterFar } 
            }));
            // Clear refreshing state for this spec
            setRefreshingPhotos(prev => {
              const next = new Set(prev);
              next.delete(specId);
              return next;
            });
          }
        })
      );
      
      // Small delay between batches
      if (i + BATCH_SIZE < specsToLoad.length) {
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }
  };
  
  loadPhotos();
  
  return () => {
    cancelled = true;
  };
}, [expandedRowsPhotos, photoRefreshKey, job, jobYear, jobMonth]);

  const openAssignModal = (item: ExtraWorkItem) => {
    setApprovingItem(item);
    setChosenTeams(new Set());
    setShowAssignModal(true);
  };
  const toggleExtraRow = (id: string) =>
    setExpandedRowsExtra((prev) => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) {
      setSelectedDocFile(f);
      setShowUploadModal(true);
    }
  };
  const handleSelectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setSelectedDocFile(f);
      setShowUploadModal(true);
    }
  };
  const handleUploadDoc = async (file: File, customName: string) => {
    if (!job) return;
    const ext = file.name.split('.').pop()!;
    const name = customName.endsWith(`.${ext}`) ? customName : `${customName}.${ext}`;
    const path = `${jobYear}/${jobMonth}/${job!.type}/${job!.id}/files/${name}`;
    const tempId = String(Date.now());
    const tempUrl = URL.createObjectURL(file);
    setDocumentFiles((d) => [
      ...d,
      {
        id: tempId,
        name,
        customName: name,
        type: file.type,
        size: file.size,
        uploadedAt: new Date(),
        url: tempUrl,
        file,
        isUploading: true,
      },
    ]);
    const { error } = await supabase.storage.from('job-images').upload(path, file);
    if (error) throw error;
    const { data: urlD } = await supabase.storage.from('job-images').getPublicUrl(path);
    setDocumentFiles((d) =>
      d.map((doc) => (doc.id === tempId ? { ...doc, id: name, url: urlD.publicUrl, isUploading: false } : doc))
    );
    toast.success('File uploaded');
  };
  const handleDeleteDoc = async (doc: FileWithPreview) => {
    if (!job) return;
    const path = `${jobYear}/${jobMonth}/${job!.type}/${job!.id}/files/${doc.name}`;
    await supabase.storage.from('job-images').remove([path]);
    setDocumentFiles((d) => d.filter((x) => x.id !== doc.id));
    toast.success('File deleted');
  };

  const openEditStartDate = () => {
    if (!job) return;
    setStartDateValue(new Date(job.start_date).toISOString().slice(0, 10));
    setShowEditStartDate(true);
  };
  const confirmStartDate = async () => {
    if (!job) return;
    try {
      const { data: updatedJob, error } = await supabase
        .from('jobs')
        .update({ start_date: startDateValue })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) {
        setJob(updatedJob as Job);
        setJobNumberValue((updatedJob as Job).job_number);
        setAddressValue((updatedJob as Job).address);
      }
      toast.success('Start date updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update start date');
    } finally {
      setShowEditStartDate(false);
    }
  };

  const openEditEndDate = () => {
    if (!job) return;
    setEndDateValue(job.end_date ? new Date(job.end_date).toISOString().slice(0, 10) : '');
    setShowEditEndDate(true);
  };
  const confirmEndDate = async () => {
    if (!job) return;
    try {
      const { data: updatedJob, error } = await supabase
        .from('jobs')
        .update({ end_date: endDateValue || null })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) setJob(updatedJob as Job);
      toast.success('End date updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update end date');
    } finally {
      setShowEditEndDate(false);
    }
  };

  const openEditJobNumber = () => {
    if (!job) return;
    setJobNumberValue(job.job_number);
    setShowEditJobNumber(true);
  };
  const confirmJobNumber = async () => {
    if (!job) return;
    try {
      const { data: updatedJob, error } = await supabase
        .from('jobs')
        .update({ job_number: jobNumberValue })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) {
        setJob(updatedJob as Job);
        setJobNumberValue((updatedJob as Job).job_number);
      }
      toast.success('Job number updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update job number');
    } finally {
      setShowEditJobNumber(false);
    }
  };

  const openEditAddress = () => {
    if (!job) return;
    setAddressValue(job.address);
    setShowEditAddress(true);
  };
  const confirmAddress = async () => {
    if (!job) return;
    try {
      const { data: updatedJob, error } = await supabase
        .from('jobs')
        .update({ address: addressValue })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) {
        setJob(updatedJob as Job);
        setAddressValue((updatedJob as Job).address);
      }
      toast.success('Address updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update address');
    } finally {
      setShowEditAddress(false);
    }
  };

  const openEditKeysafe = () => {
    if (!job) return;
    setKeysafeValue(job.keysafe_code ?? '');
    setShowEditKeysafe(true);
  };
  const confirmKeysafe = async () => {
    if (!job) return;
    try {
      const { data: updatedJob, error } = await supabase
        .from('jobs')
        .update({ keysafe_code: keysafeValue })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) setJob(updatedJob as Job);
      toast.success('Keysafe information updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update keysafe information');
    } finally {
      setShowEditKeysafe(false);
    }
  };

  const openEditSurveyor = () => {
    if (!job) return;
    setSurveyorValue(job.surveyor);
    setShowEditSurveyor(true);
  };
  const confirmSurveyor = async () => {
    if (!job) return;
    try {
      const { data: updatedJob, error } = await supabase
        .from('jobs')
        .update({ surveyor: surveyorValue })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) setJob(updatedJob as Job);
      toast.success('Surveyor updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update surveyor');
    } finally {
      setShowEditSurveyor(false);
    }
  };

  const openEditAdditionalInfo = () => {
    if (!job) return;
    setAdditionalInfoValue(job.additional_info ?? '');
    setShowEditAdditionalInfo(true);
  };
  const confirmAdditionalInfo = async () => {
    if (!job) return;
    try {
      const { data: updatedJob, error } = await supabase
        .from('jobs')
        .update({ additional_info: additionalInfoValue })
        .eq('id', job.id)
        .select()
        .maybeSingle();
      if (error) throw error;
      if (updatedJob) setJob(updatedJob as Job);
      toast.success('Additional information updated');
    } catch (e) {
      console.error(e);
      toast.error('Failed to update additional information');
    } finally {
      setShowEditAdditionalInfo(false);
    }
  };

  const openManagerNote = (spec: Specification) => {
    setEditingSpec(spec);
    setEditedManagerNote(spec.manager_note || '');
    setShowManagerNoteModal(true);
  };
  const confirmManagerNote = async () => {
    if (!editingSpec) return;
    await supabase.from('specification').update({ manager_note: editedManagerNote }).eq('id', editingSpec.id);
    setSpecs((s) => s.map((x) => (x.id === editingSpec.id ? { ...x, manager_note: editedManagerNote } : x)));
    toast.success('Manager note updated');
    setShowManagerNoteModal(false);
  };

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [approvingItem, setApprovingItem] = useState<ExtraWorkItem | null>(null);
  const [chosenTeams, setChosenTeams] = useState<Set<string>>(new Set());
  const [showRemoveApprovedModal, setShowRemoveApprovedModal] = useState(false);
  const [itemToRemove, setItemToRemove] = useState<ExtraWorkItem | null>(null);

  const handleRemoveApprovedExtraWork = async (item: ExtraWorkItem) => {
    try {
      await supabase.from('extra_work_submissions').delete().eq('id', item.id);
      toast.success('Approved extra work removed');
      fetchExtraWorks();
    } catch (err) {
      console.error('Failed to remove approved extra work:', err);
      toast.error('Failed to remove approved extra work');
    } finally {
      setShowRemoveApprovedModal(false);
      setItemToRemove(null);
    }
  };

  const handleApproveExtraWork = async (item: ExtraWorkItem, teamNames: string[] = []) => {
    const { data: exists, error: dupErr } = await supabase
      .from('specification')
      .select('id')
      .eq('job_id', job!.id)
      .eq('sor_code', item.sor_code)
      .eq('location', item.location)
      .eq('notes', item.note.trim())
      .maybeSingle();
    if (dupErr) {
      console.error('Duplicate-check failed:', dupErr);
    } else if (exists) {
      toast.error('This extra has already been added to the spec.');
      return;
    }
    if (!job) return;
    if (!item.schedule) {
      toast.error('Cannot approve – missing schedule row');
      return;
    }
    try {
      const base = item.schedule.price || 0;
      const disc = base * 0.065;
      const tot = item.quantity * (base + disc);
      const { data: newSpec, error: e1 } = await supabase
        .from('specification')
        .insert({
          job_id: job.id,
          sor_code: item.sor_code,
          code_number: specs.reduce((max, s) => Math.max(max, s.code_number ?? 0), 0) + 1,
          location: item.location,
          notes: item.note.trim(),
          description: item.schedule.full_description,
          quantity: item.quantity,
          liet_aprasymas: item.schedule.lithuanian_description,
          trukme: Math.round(parseFloat(item.schedule.time) || 0),
          type_of_works: item.schedule.type_of_works,
          unit: item.schedule.unit,
          rate: base,
          discount: disc,
          total: tot,
          manager_note: '',
        })
        .select()
        .single();
      if (e1) throw e1;

      await supabase
        .from('extra_work_submissions')
        .update({ status: 'Approved', approved_at: new Date().toISOString() })
        .eq('id', item.id);

      const origId = item.original_spec_id;
      if (origId) {
        await supabase.from('specification').update({ code_omitted: 'O', total: 0 }).eq('id', origId);
        await supabase.from('sor_code_assignments').delete().eq('spec_id', origId);
      }

      if (teamNames.length) {
        const rows = [];
        for (const name of teamNames) {
          const teamId = teamsList.find((t) => t.team_name === name)?.id;
          if (!teamId) continue;
          rows.push({ job_id: job.id, spec_id: newSpec.id, team_id: teamId, sor_code: item.sor_code });
        }
        if (rows.length) await supabase.from('sor_code_assignments').insert(rows);
      }

      const from = `${jobYear}/${jobMonth}/${job.type}/${job.id}/extra-work/${item.id}`;
      const to = `${jobYear}/${jobMonth}/${job.type}/${job.id}/specification/${newSpec.id}/before`;
      let files = [];
      try {
        const res = await supabase.storage.from('job-images').list(from);
        if (res.error) throw res.error;
        files = res.data || [];
      } catch (e) {
        console.warn('Could not list extra-work attachments, skipping copy:', e);
      }
      for (const f of files) {
        try {
          await supabase.storage.from('job-images').copy(`${from}/${f.name}`, `${to}/${f.name}`);
        } catch (e) {
          console.warn(`Failed to copy ${f.name}, continuing:`, e);
        }
      }
      if (files.length > 0) {
        await supabase.from('specification').update({ before_pics: true }).eq('id', newSpec.id);
      }

      await recalcAndUpdateJobTotals([...specs, newSpec]);
      toast.success('Extra work approved!');
      await fetchExtraWorks();
      await fetchJobData();
    } catch (err) {
      console.error(err);
      toast.error('Failed to approve extra work');
    }
  };

  const handleRejectExtraWork = async (item: ExtraWorkItem) => {
    try {
      await supabase
        .from('extra_work_submissions')
        .update({ status: 'Rejected', approved_at: new Date().toISOString() })
        .eq('id', item.id);
      toast.success('Extra work rejected!');
      fetchExtraWorks();
    } catch (err) {
      console.error(err);
      toast.error('Failed to reject extra work');
    }
  };

  const handleUndoRejectedExtraWork = async (item: ExtraWorkItem) => {
    try {
      await supabase.from('extra_work_submissions').update({ status: 'Pending', approved_at: null }).eq('id', item.id);
      toast.success('Extra work moved back to Pending!');
      fetchExtraWorks();
    } catch (err) {
      console.error(err);
      toast.error('Failed to undo rejection');
    }
  };

const handleEditExtraWorkSorCodeChange = (raw: string) => {
  setExtraLookupMsg('');
  setEditingExtraWork((prev) => (prev ? { ...prev, sor_code: raw } : null));

  // Show suggestions
  if (raw.trim().length > 0) {
    const filtered = scheduleData.filter(row => 
      row.sor_code.toLowerCase().startsWith(raw.toLowerCase().trim())
    ).slice(0, 10);
    
    setExtraSorSuggestions(filtered);
    setShowExtraSuggestions(filtered.length > 0);
  } else {
    setExtraSorSuggestions([]);
    setShowExtraSuggestions(false);
  }

  debounce(async () => {
    if (raw.trim().length < 5) return;

    const { code, row } = await lookupSor(raw, scheduleData);
    if (!row) {
      setExtraLookupMsg(`SOR "${raw}" not found (will validate on Save).`);
      return;
    }

    const base = row.price || 0;
    const disc = base * 0.065;
    const qty = editingExtraWork?.quantity || 0;

    setEditingExtraWork(
      (prev) =>
        prev && {
          ...prev,
          sor_code: code,
          schedule: row,
          rate: base,
          discount: disc,
          total: qty * (base + disc),
          description: row.full_description,
          trukme: Math.round(parseFloat(row.time) || 0),
          type_of_works: row.type_of_works,
          unit: row.unit,
          liet_aprasymas: row.lithuanian_description,
        }
    );
  });
};

const selectExtraSorSuggestion = (sorCode: string) => {
  setEditingExtraWork(prev => prev ? { ...prev, sor_code: sorCode } : null);
  setExtraSorSuggestions([]);
  setShowExtraSuggestions(false);
  handleEditExtraWorkSorCodeChange(sorCode);
};


  const openEditExtraWorkModal = (item: ExtraWorkItem) => {
setEditingExtraWork({
  ...item,
  rate: item.schedule?.price ?? 0,
  description: item.schedule?.full_description ?? '',
      trukme: Math.round(parseFloat(item.schedule?.time || '0')),
      type_of_works: item.schedule?.type_of_works ?? '',
      unit: item.schedule?.unit ?? '',
      liet_aprasymas: item.schedule?.lithuanian_description ?? '',
    });
    setShowExtraWorkModal(true);
  };

  const handleConfirmEditExtraWork = async (updated: ExtraWorkItem) => {
    try {
      await supabase
        .from('extra_work_submissions')
        .update({
          sor_code: updated.sor_code,
          quantity: updated.quantity,
          location: updated.location,
          note: updated.note,
        })
        .eq('id', updated.id);
      toast.success('Extra work updated!');
      setShowExtraWorkModal(false);
      fetchExtraWorks();
    } catch (err) {
      console.error(err);
      toast.error('Failed to update extra work');
    }
  };

  // Excel/PDF generation helpers (preserved from original)
  const generateAndDownloadExcelForExtraWorksGroup = async (extras: ExtraWorkItem[]) => {
    const toastId = toast.loading('Generating Excel file…');
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Extra Works');
      [1, 4].forEach((c) => (worksheet.getColumn(c).width = 30));
      [2, 3, 5, 6].forEach((c) => (worksheet.getColumn(c).width = 8));

      const rsLogoPath = 'logo/rscapp.png';
      const { data: rsLogoUrl } = await supabase.storage.from('job-images').getPublicUrl(rsLogoPath);
      const lqLogoPath = 'logo/landqlogo.png';
      const { data: lqLogoUrl } = await supabase.storage.from('job-images').getPublicUrl(lqLogoPath);

      const fetchImageAsBase64 = async (url: string): Promise<string> => {
        const res = await fetch(url);
        if (!res.ok) throw new Error('Image fetch failed');
        const blob = await res.blob();
        const arrayBuffer = await blob.arrayBuffer();
        let orientation = 1;
        try {
          orientation = (await exifr.parse(arrayBuffer, ['Orientation']))?.Orientation || 1;
        } catch {}
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const img = await createImageBitmap(blob);
        const w = img.width;
        const h = img.height;
        switch (orientation) {
          case 2: canvas.width = w; canvas.height = h; ctx.transform(-1, 0, 0, 1, w, 0); break;
          case 3: canvas.width = w; canvas.height = h; ctx.transform(-1, 0, 0, -1, w, h); break;
          case 4: canvas.width = w; canvas.height = h; ctx.transform(1, 0, 0, -1, 0, h); break;
          case 5: canvas.width = h; canvas.height = w; ctx.transform(0, 1, 1, 0, 0, 0); break;
          case 6: canvas.width = h; canvas.height = w; ctx.transform(0, 1, -1, 0, h, 0); break;
          case 7: canvas.width = h; canvas.height = w; ctx.transform(0, -1, -1, 0, h, w); break;
          case 8: canvas.width = h; canvas.height = w; ctx.transform(0, -1, 1, 0, 0, w); break;
          default: canvas.width = w; canvas.height = h; break;
        }
        ctx.drawImage(img, 0, 0);
        return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
      };

      const getImageDimensions = async (src: string): Promise<{ width: number; height: number }> => {
        const res = await fetch(src);
        if (!res.ok) throw new Error('Image fetch failed');
        const blob = await res.blob();
        const arrayBuffer = await blob.arrayBuffer();
        let orientation = 1;
        try {
          orientation = (await exifr.parse(arrayBuffer, ['Orientation']))?.Orientation || 1;
        } catch {}
        const img = await createImageBitmap(blob);
        const rotated = [5, 6, 7, 8].includes(orientation);
        return rotated ? { width: img.height, height: img.width } : { width: img.width, height: img.height };
      };

      if (rsLogoUrl.publicUrl) {
        const id = workbook.addImage({ base64: await fetchImageAsBase64(rsLogoUrl.publicUrl), extension: 'png' });
        worksheet.addImage(id, { tl: { col: 0, row: 0 }, ext: { width: 200, height: 200 } });
      }
      if (lqLogoUrl.publicUrl) {
        const id = workbook.addImage({ base64: await fetchImageAsBase64(lqLogoUrl.publicUrl), extension: 'png' });
        worksheet.addImage(id, { tl: { col: 2, row: 0 }, ext: { width: 200, height: 200 } });
      }
      worksheet.getRow(1).height = 150;

      worksheet.getCell('A2').value = 'ADDRESS:';
      worksheet.getCell('A2').font = { bold: true };
      worksheet.getCell('B2').value = job?.address || '';
      worksheet.getCell('A3').value = 'Job Number:';
      worksheet.getCell('A3').font = { bold: true };
      worksheet.getCell('B3').value = job?.job_number || '';
      worksheet.addRow([]);

      const header = worksheet.addRow([
        'Location',
        'SOR Code',
        'Notes',
        'Description',
        'QT',
        'Unit',
        'Rate (£)',
        'Discount (£)',
        'Total (£)',
      ]);
      header.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } };
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { horizontal: 'center' };
      });

      let rowIdx = header.number + 1;
      for (const item of extras) {
        worksheet.getRow(rowIdx).values = [
          item.location,
          item.sor_code,
          item.note,
          item.schedule?.full_description || '',
          item.quantity,
          item.schedule?.unit || '',
          item.schedule?.price || 0,
          item.discount,
          item.total,
        ];
        worksheet.getRow(rowIdx).height = 30;
        worksheet.getRow(rowIdx).alignment = { wrapText: true, vertical: 'middle' };
        rowIdx++;

        if (item.attachments.length) {
          const COL_BASE = 0;
          const PER_ROW = 2;
          let imgRow = rowIdx;

          for (let start = 0; start < item.attachments.length; start += PER_ROW) {
            const batch = item.attachments.slice(start, start + PER_ROW);
            for (let i = 0; i < batch.length; i++) {
              const url = batch[i].image_url;
              const { width: ow, height: oh } = await getImageDimensions(url);
              const MAX_W = 300,
                MAX_H = 250;
              const ratio = Math.min(MAX_W / ow, MAX_H / oh, 1);
              const w = ow * ratio,
                h = oh * ratio;
              const base64 = await fetchImageAsBase64(url);
              const ext = url.endsWith('.png') ? 'png' : 'jpeg';
              const imgId = workbook.addImage({ base64, extension: ext });
              worksheet.addImage(imgId, { tl: { col: COL_BASE + i * 3, row: imgRow - 1 }, ext: { width: w, height: h } });
            }
            worksheet.getRow(imgRow).height = 180;
            imgRow++;
          }
          rowIdx = imgRow;
        }
        worksheet.addRow([]);
        rowIdx++;
      }

      worksheet.columns = [
        { key: 'location', width: 20 },
        { key: 'sor_code', width: 15 },
        { key: 'notes', width: 30 },
        { key: 'description', width: 40 },
        { key: 'qt', width: 10 },
        { key: 'unit', width: 10 },
        { key: 'rate', width: 15 },
        { key: 'discount', width: 15 },
        { key: 'total', width: 15 },
      ];

      const buf = await workbook.xlsx.writeBuffer();
      const base = `${jobYear}/${jobMonth}/${job!.type}/${job!.id}/extra-work/`;
      const { data: existing } = await supabase.storage.from('job-images').list(base);
      const idx = (existing?.length || 0) + 1;
      const fileName = `ExtraWorks${idx}.xlsx`;
      const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      await supabase.storage.from('job-images').upload(base + fileName, blob);
      saveAs(blob, fileName);
      toast.success('Excel file generated', { id: toastId });
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Excel file', { id: toastId });
    }
  };

  const generateAndDownloadPdfForExtraWorksGroup = async (extras: ExtraWorkItem[]) => {
    const toastId = toast.loading('Generating PDF file…');
    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const MARGIN = 40;
      let cursorY = MARGIN;

      const fetchImageAsBase64 = async (url: string): Promise<string> => {
        const res = await fetch(url);
        if (!res.ok) throw new Error('Image fetch failed');
        const blob = await res.blob();
        const arrayBuffer = await blob.arrayBuffer();
        let orientation = 1;
        try {
          orientation = (await exifr.parse(arrayBuffer, ['Orientation']))?.Orientation || 1;
        } catch {}
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;
        const img = await createImageBitmap(blob);
        const w = img.width;
        const h = img.height;
        switch (orientation) {
          case 2: canvas.width = w; canvas.height = h; ctx.transform(-1, 0, 0, 1, w, 0); break;
          case 3: canvas.width = w; canvas.height = h; ctx.transform(-1, 0, 0, -1, w, h); break;
          case 4: canvas.width = w; canvas.height = h; ctx.transform(1, 0, 0, -1, 0, h); break;
          case 5: canvas.width = h; canvas.height = w; ctx.transform(0, 1, 1, 0, 0, 0); break;
          case 6: canvas.width = h; canvas.height = w; ctx.transform(0, 1, -1, 0, h, 0); break;
          case 7: canvas.width = h; canvas.height = w; ctx.transform(0, -1, -1, 0, h, w); break;
          case 8: canvas.width = h; canvas.height = w; ctx.transform(0, -1, 1, 0, 0, w); break;
          default: canvas.width = w; canvas.height = h; break;
        }
        ctx.drawImage(img, 0, 0);
        return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
      };

      const getImageDimensions = async (src: string): Promise<{ width: number; height: number }> => {
        const res = await fetch(src);
        if (!res.ok) throw new Error('Image fetch failed');
        const blob = await res.blob();
        const arrayBuffer = await blob.arrayBuffer();
        let orientation = 1;
        try {
          orientation = (await exifr.parse(arrayBuffer, ['Orientation']))?.Orientation || 1;
        } catch {}
        const img = await createImageBitmap(blob);
        const rotated = [5, 6, 7, 8].includes(orientation);
        return rotated ? { width: img.height, height: img.width } : { width: img.width, height: img.height };
      };

      const rsLogoPath = 'logo/rscapp.png';
      const { data: rsLogoUrl } = await supabase.storage.from('job-images').getPublicUrl(rsLogoPath);
      if (rsLogoUrl.publicUrl) {
        const base64 = await fetchImageAsBase64(rsLogoUrl.publicUrl);
        doc.addImage('data:image/png;base64,' + base64, 'PNG', MARGIN, cursorY, 80, 80);
      }
      const lqLogoPath = 'logo/landqlogo.png';
      const { data: lqLogoUrl } = await supabase.storage.from('job-images').getPublicUrl(lqLogoPath);
      if (lqLogoUrl.publicUrl) {
        const base64 = await fetchImageAsBase64(lqLogoUrl.publicUrl);
        doc.addImage('data:image/png;base64,' + base64, 'PNG', MARGIN + 100, cursorY, 80, 80);
      }
      cursorY += 100;

      doc.setFontSize(12);
      doc.setFont('helvetica', 'bold');
      doc.text('ADDRESS:', MARGIN, cursorY);
      doc.setFont('helvetica', 'normal');
      doc.text(job?.address || '', MARGIN + 70, cursorY);
      cursorY += 18;
      doc.setFont('helvetica', 'bold');
      const displayJobNumber = job?.job_number?.trim() || '—';
      doc.text(`Job Number:  ${displayJobNumber}`, MARGIN, cursorY);
      cursorY += 30;

      const tableColumnTitles = [
        'Location',
        'SOR Code',
        'Notes',
        'Description',
        'QT',
        'Unit',
        'Rate (£)',
        'Discount (£)',
        'Total (£)',
      ];

      let currentY = cursorY;
      for (const item of extras) {
        const singleRow = [
          [
            item.location,
            item.sor_code,
            item.note || '-',
            item.schedule?.full_description || '-',
            String(item.quantity),
            item.schedule?.unit || '-',
            (item.schedule?.price || 0).toFixed(2),
            item.discount.toFixed(2),
            item.total.toFixed(2),
          ],
        ];

        if (currentY + 30 > doc.internal.pageSize.getHeight() - MARGIN) {
          doc.addPage();
          currentY = MARGIN;
        }

        if (item === extras[0]) {
          autoTable(doc, {
            startY: currentY,
            head: [tableColumnTitles],
            body: singleRow,
            margin: { left: MARGIN, right: MARGIN },
            styles: { font: 'helvetica', fontSize: 10, cellPadding: 4 },
            headStyles: { fillColor: [255, 0, 0], textColor: [255, 255, 255], halign: 'center' },
            theme: 'grid',
          });
        } else {
          autoTable(doc, {
            startY: currentY,
            head: [],
            body: singleRow,
            margin: { left: MARGIN, right: MARGIN },
            styles: { font: 'helvetica', fontSize: 10, cellPadding: 4 },
            theme: 'grid',
          });
        }

        currentY = (doc as any).lastAutoTable.finalY + 10;

        for (const att of item.attachments) {
          if (currentY + 150 > doc.internal.pageSize.getHeight() - MARGIN) {
            doc.addPage();
            currentY = MARGIN;
          }
          const { width: ow, height: oh } = await getImageDimensions(att.image_url);
          const MAX_W = 200,
            MAX_H = 150;
          const ratio = Math.min(MAX_W / ow, MAX_H / oh, 1);
          const w = ow * ratio,
            h = oh * ratio;
          const base64 = await fetchImageAsBase64(att.image_url);
          const imgType = att.image_url.endsWith('.png') ? 'PNG' : 'JPEG';
          doc.addImage('data:image/' + imgType.toLowerCase() + ';base64,' + base64, imgType, MARGIN, currentY, w, h);
          doc.setFontSize(9);
          doc.text(`${item.sor_code} — ${item.location}`, MARGIN, currentY + h + 12);
          currentY += h + 30;
        }
        currentY += 10;
      }

      const pdfBlob = doc.output('blob');
      const pdfFileName = `ExtraWorks_${Date.now()}.pdf`;
      saveAs(pdfBlob, pdfFileName);
      toast.success('PDF file generated', { id: toastId });
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to generate PDF', { id: toastId });
    }
  };

  const handleChecked = async (specId: string) => {
    if (!currentUserName) {
      toast.error('No user');
      return;
    }
    try {
      await supabase.from('specification').update({ checked: currentUserName }).eq('id', specId);
      setCheckedRows((c) => ({ ...c, [specId]: currentUserName }));
      toast.success('Marked as checked');
    } catch {
      toast.error('Failed to save checked state');
    }
  };
  const handleUncheck = async (specId: string) => {
    try {
      await supabase.from('specification').update({ checked: null }).eq('id', specId);
      setCheckedRows((prev) => {
        const next = { ...prev };
        delete next[specId];
        return next;
      });
      toast.success('Unchecked');
    } catch (err) {
      console.error('Failed to uncheck:', err);
      toast.error('Failed to uncheck');
    }
  };

const selectSorCodeSuggestion = (sorCode: string) => {
  setSorForm(prev => ({ ...prev, sor_code: sorCode }));
  setSorCodeSuggestions([]);
  setShowSorSuggestions(false);
  handleSorModalCodeChange(sorCode);
};

const handleSorModalCodeChange = (rawCode: string) => {
  setSorForm((f) => ({ ...f, sor_code: rawCode }));
  setSorLookupMsg('');
  setIsSorFormValid(false);

  // Show suggestions
  if (rawCode.trim().length > 0) {
    const filtered = scheduleData.filter(row => 
      row.sor_code.toLowerCase().startsWith(rawCode.toLowerCase().trim())
    ).slice(0, 10);
    
    setSorCodeSuggestions(filtered);
    setShowSorSuggestions(filtered.length > 0);
  } else {
    setSorCodeSuggestions([]);
    setShowSorSuggestions(false);
  }

debounce(async () => {
  if (rawCode.trim().length === 0) {
    setIsSorFormValid(false);
    return;
  }
  const { code, row } = await lookupSor(rawCode, scheduleData);
  if (!row) {
    setSorLookupMsg(`SOR "${rawCode}" not found (will validate on Save).`);
    setIsSorFormValid(false);
    return;
  }

  // ✅ If we got here, we have a valid row (either from cache or database)
  setIsSorFormValid(true);
  setSorLookupMsg(''); // Clear any error message
  
  setSorForm((f) => {
    const rate = row.price || 0;
    const dRate = round(f.discountRate ?? 6.5, 2) / 100;
    const discount = rate * dRate;
    const qty = f.quantity || 0;
    return {
      ...f,
      sor_code: code,
      description: row.full_description,
      unit: row.unit,
      rate,
      discount,
      trukme: Math.round(parseFloat(row.time) || 0),
      type_of_works: row.type_of_works,
      liet_aprasymas: row.lithuanian_description,
      total: qty * (rate + discount),
    };
  });
});
};


const handleAmendCodeChange = (rawCode: string) => {
  setAmendForm((f) => ({ ...f, replacement: { ...f.replacement, sor_code: rawCode } }));
  setAmendLookupMsg('');

  // Show suggestions
  if (rawCode.trim().length > 0) {
    const filtered = scheduleData.filter(row => 
      row.sor_code.toLowerCase().startsWith(rawCode.toLowerCase().trim())
    ).slice(0, 10);
    
    setAmendSorSuggestions(filtered);
    setShowAmendSuggestions(filtered.length > 0);
  } else {
    setAmendSorSuggestions([]);
    setShowAmendSuggestions(false);
  }

  debounce(async () => {
    if (rawCode.trim().length < 5) return;

    const { code, row } = await lookupSor(rawCode, scheduleData);
    if (!row) {
      setAmendLookupMsg(`SOR "${rawCode}" not found (will validate on Confirm).`);
      return;
    }

    setAmendForm((f) => {
      const base = row.price || 0;
      const disc = (base * round(f.replacement.discountRate ?? 6.5, 2)) / 100;
      const qty = f.replacement.quantity || 0;
      return {
        ...f,
        replacement: {
          ...f.replacement,
          sor_code: code,
          description: row.full_description,
          unit: row.unit,
          rate: base,
          discount: disc,
          trukme: Math.round(parseFloat(row.time) || 0),
          type_of_works: row.type_of_works,
          liet_aprasymas: row.lithuanian_description,
          total: qty * (base + disc),
        },
      };
    });
  });
};

const selectAmendSorSuggestion = (sorCode: string) => {
  setAmendForm(prev => ({ ...prev, replacement: { ...prev.replacement, sor_code: sorCode } }));
  setAmendSorSuggestions([]);
  setShowAmendSuggestions(false);
  handleAmendCodeChange(sorCode);
};


const handleSorModalFieldChange = (field: keyof SorModalForm, value: string | number) => {
  setSorForm((prev) => {
    const updated = { ...prev, [field]: value };
    if (['quantity', 'rate', 'discountRate'].includes(field)) {
      const qty = field === 'quantity' ? Number(value) : prev.quantity;
      const rt  = field === 'rate' ? Number(value) : prev.rate;
      const dpt = field === 'discountRate' ? Number(value) : prev.discountRate;
      const dRate = round(dpt, 2);
      const newDiscount = (rt * dRate) / 100;
      const newTotal = qty * (rt + newDiscount);
      updated.discount = newDiscount;
      updated.total = newTotal;
      
      // Revalidate when quantity changes
      if (field === 'quantity') {
        setIsSorFormValid(qty > 0 && prev.description !== '');
      }
    }
    return updated;
  });
};


  const handleSorModalConfirm = async () => {
    if (!job) {
      toast.error('No job loaded');
      return;
    }
    if (!sorForm.sor_code) {
      toast.error('SOR Code is required');
      return;
    }
    if (sorForm.quantity <= 0) {
      toast.error('Quantity must be > 0');
      return;
    }
    try {
      let updatedSpecs = [...specs];
      if (sorMode === 'add') {
        const nextCodeNumber = specs.reduce((max, s) => Math.max(max, s.code_number ?? 0), 0) + 1;
        const { data, error } = await supabase
          .from('specification')
          .insert({
            job_id: job.id,
            sor_code: sorForm.sor_code,
            code_number: nextCodeNumber,
            location: sorForm.location,
            notes: sorForm.notes,
            manager_note: sorForm.manager_note,
            description: sorForm.description,
            quantity: sorForm.quantity,
            liet_aprasymas: sorForm.liet_aprasymas,
            trukme: sorForm.trukme,
            type_of_works: sorForm.type_of_works,
            unit: sorForm.unit,
            rate: sorForm.rate,
            discount: sorForm.discount,
            total: sorForm.total,
          })
          .select()
          .single();
        if (error) throw error;
        updatedSpecs = [...specs, data];
        setSpecs(updatedSpecs);
        toast.success('New SOR code added!');
      } else {
        if (!sorForm.id) throw new Error('Missing ID for edit');
        const { error } = await supabase
          .from('specification')
          .update({
            sor_code: sorForm.sor_code,
            location: sorForm.location,
            notes: sorForm.notes,
            manager_note: sorForm.manager_note,
            description: sorForm.description,
            quantity: sorForm.quantity,
            liet_aprasymas: sorForm.liet_aprasymas,
            trukme: sorForm.trukme,
            type_of_works: sorForm.type_of_works,
            unit: sorForm.unit,
            rate: sorForm.rate,
            discount: sorForm.discount,
            total: sorForm.total,
          })
          .eq('id', sorForm.id);
        if (error) throw error;
        updatedSpecs = specs.map((r) => (r.id === sorForm.id ? ({ ...r, ...sorForm } as Specification) : r));
        setSpecs(updatedSpecs);
        toast.success('SOR code updated!');
      }
      setShowSorModal(false);
      await recalcAndUpdateJobTotals(updatedSpecs);
    } catch (e: any) {
      console.error(e);
      toast.error(e.message || 'Failed to save SOR code');
    }
  };

  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [rowToRemove, setRowToRemove] = useState<Specification | null>(null);
  const handleRemoveClick = (row: Specification) => {
    setRowToRemove(row);
    setShowRemoveModal(true);
  };
  const confirmRemoveSpec = async () => {
    if (!rowToRemove || !job) return;
    try {
      await supabase.from('sor_code_assignments').delete().eq('spec_id', rowToRemove.id);
      const { error } = await supabase.from('specification').delete().eq('id', rowToRemove.id);
      if (error) throw error;
      const next = specs.filter((s) => s.id !== rowToRemove.id);
      setSpecs(next);
      await recalcAndUpdateJobTotals(next);
      toast.success('SOR code removed');
    } catch (err) {
      console.error('Failed to remove spec:', err);
      toast.error('Failed to remove SOR code');
    } finally {
      setShowRemoveModal(false);
      setRowToRemove(null);
    }
  };

  const openAmendModal = (row: Specification) => {
    setAmendTarget(row);
    setShowAmendModal(true);
  };

const confirmAmend = async () => {
  if (!amendTarget || !job) return;

  const orig = amendTarget;

  try {
    if (!scheduleData || scheduleData.length === 0) {
      toast.error('Schedule data not loaded yet. Please wait and try again.');
      return;
    }
    
    if (amendForm.mode === 'remove') {
      // Simple omit: mark code_omitted='O' and zero the total
      const oldNotes = orig.notes || '';
      const combinedNotes = amendForm.note
        ? `${amendForm.note}${oldNotes ? ` (${oldNotes})` : ''}`
        : oldNotes;

      const { error: updErr } = await supabase
        .from('specification')
        .update({
          code_omitted: 'O',
          total: 0,
          notes: combinedNotes,
        })
        .eq('id', orig.id);
      if (updErr) throw updErr;

      // Unassign from teams
      await supabase.from('sor_code_assignments').delete().eq('spec_id', orig.id);

      // Update local state & totals
      const next = specs.map((s) =>
        s.id === orig.id ? { ...s, code_omitted: 'O', total: 0, notes: combinedNotes } : s
      );
      setSpecs(next);
      await recalcAndUpdateJobTotals(next);
      toast.success('Code omitted');
    } else {
      // Replace mode → create PENDING EXTRA WORK
      const r = amendForm.replacement;
      if (!r.sor_code || r.quantity <= 0) {
        toast.error('Replacement code & qty required');
        return;
      }

      // 🔎 Block if SOR is invalid
      const { code: validatedCode, row: validatedRow } = await lookupSor(r.sor_code, scheduleData);
      if (!validatedRow) {
        toast.error(`SOR "${r.sor_code}" not found. Please check the code.`);
        return;
      }
      r.sor_code = validatedCode;

      const submissionId = crypto.randomUUID();

      await supabase.from('extra_work_submissions').insert({
        id: submissionId,
        job_id: job.id,
        sor_code: r.sor_code,
        quantity: r.quantity,
        location: r.location,
        unit: r.unit,
        category: orig.type_of_works,
        original_spec_id: orig.id, // link back
        note: `${orig.sor_code} × ${orig.quantity} to be replaced by ${r.sor_code}${
          amendForm.note?.trim() ? ` — ${amendForm.note.trim()}` : ''
        }`,
        description: r.description,
        status: 'Pending',
        submitted_at: new Date().toISOString(),
      });

      // Copy original BEFORE images into the new extra folder
      const originalBeforeFolder = `${jobYear}/${jobMonth}/${job.type}/${job.id}/specification/${orig.id}/before`;
      const newExtraFolder = `${jobYear}/${jobMonth}/${job.type}/${job.id}/extra-work/${submissionId}`;

      const { data: beforeFiles } = await supabase.storage
        .from('job-images')
        .list(originalBeforeFolder, { limit: 1000 });

      if (beforeFiles && beforeFiles.length > 0) {
        for (const fileEntry of beforeFiles) {
          const filename = fileEntry.name;
          const srcPath = `${originalBeforeFolder}/${filename}`;
          const destPath = `${newExtraFolder}/${filename}`;
          try {
            await supabase.storage.from('job-images').copy(srcPath, destPath);
          } catch (copyErr) {
            console.warn(`Failed to copy ${filename}:`, copyErr);
          }
          await supabase.from('extra_work_attachments').insert({
            id: crypto.randomUUID(),
            submission_id: submissionId,
            image_url: destPath,
            uploaded_at: new Date().toISOString(),
          });
        }
      }

      toast.success('Replacement submitted as pending extra work');
    }

    setShowAmendModal(false);
    setAmendTarget(null);
    fetchJobData();
    fetchExtraWorks();
  } catch (err) {
    console.error('Failed to amend code:', err);
    toast.error('Failed to amend code');
  }
};

const getFilteredTeamsByCategory = (category: 'rsc' | 'subcontractor' | 'electric') => {
  const categoryMap = {
    rsc: ['RS MULTITRADER', 'CLEANING / DECS', 'CLEARANCE'],
    subcontractor: ['SUBCONTRACTOR'],
    electric: ['ELECTRIC'],
  };
  
  return teamsList
    .filter(t => categoryMap[category].includes(t.team_type || ''))
    .sort((a, b) => a.team_name.localeCompare(b.team_name));
};

const getCategoryTeamCount = (category: 'rsc' | 'subcontractor' | 'electric') => {
  return getFilteredTeamsByCategory(category).length;
};

  const toggleTeamSpecAssignment = (teamId: string, specId: string) => {
    setTeamSorAssignments((prev) => {
      const current = new Set(prev[teamId] || []);
      if (current.has(specId)) current.delete(specId);
      else current.add(specId);
      return { ...prev, [teamId]: Array.from(current) };
    });
  };
  const toggleTeamCollapse = (teamId: string) => {
    setCollapsedTeams((c) => ({ ...c, [teamId]: !c[teamId] }));
  };

  const toggleChosenTeam = (name: string) => {
    setChosenTeams((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };
  const confirmApproveExtraToTeams = async () => {
    if (!approvingItem) return;
    await handleApproveExtraWork(approvingItem, Array.from(chosenTeams));
    setShowAssignModal(false);
    setApprovingItem(null);
  };

const openAddSor = () => {
  setSorMode('add');
  setSorForm(initialSorForm);
  setIsSorFormValid(false); // Reset validation
  setShowSorModal(true);
};
const openEditSor = (row: Specification) => {
  setSorMode('edit');
  setSorForm({
    id: row.id,
    sor_code: row.sor_code,
    location: row.location,
    notes: row.notes || '',
    manager_note: row.manager_note || '',
    quantity: row.quantity,
    discountRate: row.rate > 0 ? round((row.discount / row.rate) * 100, 2) : 6.5,
    rate: row.rate,
    discount: row.discount,
    total: row.total,
    description: row.description,
    type_of_works: row.type_of_works,
    unit: row.unit,
    trukme: row.trukme,
    liet_aprasymas: row.liet_aprasymas,
  });
  setIsSorFormValid(true); // Editing existing code - already valid
  setShowSorModal(true);
};


const ImageUploadModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  onFile: (f: File | null) => void;
  onBatchFilesSelected?: (files: File[]) => void; // 👈 add this
  palette: any;
  uploadType?: 'single' | 'batch';
  selectedFile: File | null;
}> = ({ isOpen, onClose, onConfirm, onFile, onBatchFilesSelected, palette, uploadType = 'single', selectedFile }) => {
  if (!isOpen) return null;
  
  if (uploadType === 'batch') {
    return (
      <EnhancedModal isOpen={isOpen} onClose={onClose} title="Select DURING Images (up to 20)" palette={palette}>
        <div className="space-y-4">
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              if (e.target.files) {
const filesArray = Array.from(e.target.files).slice(0, 20);
onBatchFilesSelected?.(filesArray);
                // DON'T close the modal or reset uploadInfo here
              }
            }}
            className="block w-full text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose} className="hover:bg-white/5">
              Cancel
            </Button>
          </div>
        </div>
      </EnhancedModal>
    );
  }

// Single image upload with preview
  return (
    <EnhancedModal isOpen={isOpen} onClose={onClose} title="Upload Image" palette={palette}>
      <div className="space-y-4">
        {/* Standard file picker */}
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0] || null;
            onFile(file);
          }}
          className="block w-full text-sm"
        />
        
        {/* Paste from clipboard button */}
        <button
          type="button"
          onClick={async () => {
            try {
              const clipboardItems = await navigator.clipboard.read();
              for (const item of clipboardItems) {
                // Look for image types
                const imageType = item.types.find(type => type.startsWith('image/'));
                if (imageType) {
                  const blob = await item.getType(imageType);
                  // Convert blob to File object
                  const file = new File([blob], `pasted-image-${Date.now()}.png`, { type: imageType });
                  onFile(file);
                  toast.success('Image pasted from clipboard!');
                  return;
                }
              }
              toast.error('No image found in clipboard');
            } catch (err) {
              console.error('Clipboard error:', err);
              toast.error('Could not access clipboard. Try copying the image again.');
            }
          }}
          className={`w-full px-4 py-3 rounded-lg border-2 border-dashed ${palette.border} hover:border-white/50 hover:bg-white/5 transition flex items-center justify-center gap-2 text-sm`}
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
          Paste from Clipboard
        </button>
        
        {/* Image Preview */}
        {selectedFile && (
          <div className={`mt-4 p-4 rounded-lg border ${palette.border}`}>
            <p className="text-sm mb-2">Selected: {selectedFile.name}</p>
            <img 
              src={URL.createObjectURL(selectedFile)} 
              alt="Preview" 
              className="max-w-full max-h-64 rounded object-contain"
            />
          </div>
        )}
        
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} className="hover:bg-white/5">
            Cancel
          </Button>
          <Button 
            onClick={onConfirm}
            disabled={!selectedFile}
          >
            Upload
          </Button>
        </div>
      </div>
    </EnhancedModal>
  );
};

  const handleRenameDoc = async (doc: FileWithPreview, newName: string) => {
    if (!job) return;
    if (!newName || newName === doc.name) return;
    const base = `${jobYear}/${jobMonth}/${job!.type}/${job!.id}/files/`;
    const from = base + doc.name;
    const to = base + newName;
    try {
      const { error: copyErr } = await supabase.storage.from('job-images').copy(from, to);
      if (copyErr) throw copyErr;
      const { error: delErr } = await supabase.storage.from('job-images').remove([from]);
      if (delErr) throw delErr;
      const { data: urlD } = await supabase.storage.from('job-images').getPublicUrl(to);
      setDocumentFiles((d) =>
        d.map((f) => (f.id === doc.id ? { ...f, name: newName, customName: newName, url: urlD.publicUrl } : f))
      );
      toast.success('File renamed');
    } catch (e) {
      console.error(e);
      toast.error('Failed to rename file');
    }
  };

  // ========== RENDER ==========
  if (loading) {
    return (
      <div className="p-8">
        <LoadingSpinner />
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-8 text-red-500">
        <p>{error}</p>
      </div>
    );
  }
  if (!job) {
    return (
      <div className="p-8">
        <p>No job found.</p>
      </div>
    );
  }

  const isCompleted = !!job.completionjobdate || job.status === 'completed';

  return (
    <section
      ref={sectionRef as any}
      className={`p-6 md:p-10 transition-all duration-700 ${
        visible ? 'opacity-100 animate-[hero3-intro_700ms_ease-out]' : 'opacity-0'
      } ${palette.text}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={() => navigate(-1)} className="hover:bg-white/5">
            <ArrowLeft className="mr-2" size={18} /> Back
          </Button>
          <h1 className="text-2xl font-semibold">Job Details</h1>
{isCompleted && (
  <span className="ml-3 inline-flex items-center text-emerald-500 text-sm">
    <CheckCircle size={16} className="mr-1" /> Completed
    {job.completionjobdate && (
      <span className="ml-1">
        ({new Date(job.completionjobdate).toLocaleDateString()})
      </span>
    )}
  </span>
)}
        </div>
        <div className="flex items-center gap-2">
<Switch
  isSelected={showPrices}
  onChange={setShowPrices}
  className="mr-4"
>
  <span className="flex items-center gap-2">
    <span className="text-lg">£</span>
  </span>
</Switch>
<Button variant="ghost" onClick={() => setShowAssignTeamsModal(true)} className="hover:bg-white/5">
            <Users size={16} className="mr-2" /> Assign Teams
          </Button>
<Button
  variant="ghost"
  onClick={() => job?.id && navigate(`/manager/jobs/${job.id}/generate-files`)}
  className="hover:bg-white/5"
>
  <FileGeneratorIcon size={16} className="mr-2" /> File Generator
</Button>
          {!isCompleted ? (
            <Button onClick={() => setShowCompleteModal(true)} className="bg-emerald-600 hover:bg-emerald-500">
              <Check className="mr-2" size={16} /> Complete
            </Button>
          ) : (
            <Button onClick={() => setShowResumeModal(true)} className="bg-yellow-600 hover:bg-yellow-500">
              <RotateCcw className="mr-2" size={16} /> Resume
            </Button>
          )}
        </div>
      </div>

      {/* Meta cards */}
      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <SectionCard palette={palette}>
          <div className="flex items-center gap-3">
            <Building2 size={18} />
            <div>
              <div className="text-xs opacity-70">Address</div>
              <div className="font-medium">{job.address}</div>
            </div>
          </div>
        </SectionCard>
        <SectionCard palette={palette}>
          <div className="flex items-center gap-3">
            <Shield size={18} />
            <div>
              <div className="text-xs opacity-70">Job Number</div>
              <div className="font-medium">{job.job_number}</div>
            </div>
          </div>
        </SectionCard>
        <SectionCard palette={palette}>
          <div className="flex items-center gap-3">
            <Users size={18} />
            <div>
              <div className="text-xs opacity-70">Assigned Teams</div>
              <div className="font-medium">{assignedTeams.length ? assignedTeams.join(', ') : '—'}</div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Tabs */}
      <div className={`rounded-2xl border ${palette.border} ${palette.card}`}>
        <div className={`flex items-center gap-2 p-2 border-b ${palette.border}`}>
          {(['details', 'codes', 'documents', 'photos', 'notes'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`px-4 py-2 rounded-lg text-sm ${activeTab === t ? 'bg-white/10' : 'hover:bg-white/5'}`}
            >
              {t === 'notes' ? 'Extra Works' : t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
          <div className="ml-auto pr-2">
            {activeTab === 'codes' && (
              <>
                <Button onClick={openAddSor}>
                  <Plus size={16} className="mr-2" /> Add SOR
                </Button>
                <Button variant="ghost" onClick={() => setShowSpecUpload(true)} className="hover:bg-white/5 ml-2">
                  <Upload size={16} className="mr-2" /> Upload Spec
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Tab content */}
        <div className="p-4 md:p-6">
          {/* DETAILS TAB */}
          {activeTab === 'details' && (
            <div className="grid md:grid-cols-2 gap-4">
              {/* LEFT COLUMN */}
              <div className="space-y-4">
                <SectionCard palette={palette}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs opacity-60">Address</div>
                      <div className="font-medium truncate">{job.address || '—'}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        onClick={() => copyText('Address', job.address)}
                        className="hover:bg-white/5"
                        title="Copy"
                      >
                        <Copy size={16} />
                      </Button>
                      <Button variant="ghost" onClick={openEditAddress} className="hover:bg-white/5" title="Edit">
                        <Edit2 size={16} />
                      </Button>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard palette={palette}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs opacity-60">Keysafe</div>
                      <div className="font-medium">{job.keysafe_code || '—'}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        onClick={() => copyText('Keysafe', job.keysafe_code)}
                        className="hover:bg-white/5"
                        title="Copy"
                      >
                        <Copy size={16} />
                      </Button>
                      <Button variant="ghost" onClick={openEditKeysafe} className="hover:bg-white/5" title="Edit">
                        <Edit2 size={16} />
                      </Button>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard palette={palette}>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs opacity-60">Start date</div>
                        <div className="font-medium">{new Date(job.start_date).toLocaleDateString()}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          onClick={() => copyText('Start date', new Date(job.start_date).toLocaleDateString())}
                          className="hover:bg-white/5"
                          title="Copy"
                        >
                          <Copy size={16} />
                        </Button>
                        <Button variant="ghost" onClick={openEditStartDate} className="hover:bg-white/5" title="Edit">
                          <Edit2 size={16} />
                        </Button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-xs opacity-60">End date</div>
                        <div className="font-medium">
                          {job.end_date ? new Date(job.end_date).toLocaleDateString() : '—'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          onClick={() =>
                            copyText('End date', job.end_date ? new Date(job.end_date).toLocaleDateString() : '')
                          }
                          className="hover:bg-white/5"
                          title="Copy"
                        >
                          <Copy size={16} />
                        </Button>
                        <Button variant="ghost" onClick={openEditEndDate} className="hover:bg-white/5" title="Edit">
                          <Edit2 size={16} />
                        </Button>
                      </div>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard palette={palette}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs opacity-60">Currently Assigned Teams</div>
                      <div className="font-medium truncate">
                        {assignedTeams.length ? assignedTeams.join(', ') : '—'}
                      </div>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard palette={palette}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs opacity-60">All Assigned Teams</div>
                      <div className="font-medium whitespace-pre-wrap break-words">
                        {job.all_teams?.trim() ? job.all_teams : '—'}
                      </div>
                    </div>
                  </div>
                </SectionCard>
              </div>

              {/* RIGHT COLUMN */}
              <div className="space-y-4">
                <SectionCard palette={palette}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs opacity-60">Job number</div>
                      <div className="font-medium">{job.job_number || '—'}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        onClick={() => copyText('Job number', job.job_number)}
                        className="hover:bg-white/5"
                        title="Copy"
                      >
                        <Copy size={16} />
                      </Button>
                      <Button variant="ghost" onClick={openEditJobNumber} className="hover:bg-white/5" title="Edit">
                        <Edit2 size={16} />
                      </Button>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard palette={palette}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs opacity-60">Type</div>
                      <div className="font-medium">{job.type || '—'}</div>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard palette={palette}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs opacity-60">Surveyor</div>
                      <div className="font-medium">{job.surveyor || '—'}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        onClick={() => copyText('Surveyor', job.surveyor)}
                        className="hover:bg-white/5"
                        title="Copy"
                      >
                        <Copy size={16} />
                      </Button>
                      <Button variant="ghost" onClick={openEditSurveyor} className="hover:bg-white/5" title="Edit">
                        <Edit2 size={16} />
                      </Button>
                    </div>
                  </div>
                </SectionCard>

                <SectionCard palette={palette}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-full min-w-0">
                      <div className="text-xs opacity-60">Additional info</div>
                      <div className="font-medium whitespace-pre-wrap break-words">
                        {job.additional_info || '—'}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 self-start">
                      <Button
                        variant="ghost"
                        onClick={() => copyText('Additional info', job.additional_info)}
                        className="hover:bg-white/5"
                        title="Copy"
                      >
                        <Copy size={16} />
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={openEditAdditionalInfo}
                        className="hover:bg-white/5"
                        title="Edit"
                      >
                        <Edit2 size={16} />
                      </Button>
                    </div>
                  </div>
                </SectionCard>
                <SectionCard palette={palette}>
  <div className="flex items-center justify-between gap-2">
    <div className="w-full min-w-0">
      <div className="text-xs opacity-60">Days of Work</div>
      <div className="font-medium text-lg">
        {daysOfWork} {parseFloat(daysOfWork) === 1 ? 'day' : 'days'}
      </div>
      <div className="text-xs opacity-60 mt-1">
      </div>
    </div>
  </div>
</SectionCard>
              </div>

              {/* Totals */}
              <SectionCard palette={palette} className="md:col-span-2">
<div className="grid grid-cols-3 gap-4 text-sm">
  <div>
    <div className="opacity-60">Net total</div>
    <div className="font-semibold">{showPrices ? `£${(job.price || 0).toFixed(2)}` : '••••'}</div>
  </div>
  <div>
    <div className="opacity-60">VAT (20%)</div>
    <div className="font-semibold">{showPrices ? `£${(job.vat || 0).toFixed(2)}` : '••••'}</div>
  </div>
  <div>
    <div className="opacity-60">Grand total</div>
    <div className="font-semibold">{showPrices ? `£${(job.grand_total || 0).toFixed(2)}` : '••••'}</div>
  </div>
</div>
              </SectionCard>
            </div>
          )}

{/* CODES TAB */}
{activeTab === 'codes' && (
  <>
    <div className="flex items-center justify-between mb-3">
      <h2 className="text-xl font-semibold">SOR Codes</h2>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className={`border-b ${palette.border}`}>
            <th className={`text-left p-2 ${palette.text} text-xs`}>Code #</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>SOR</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>Location</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>Notes</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>Description</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>QT</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>Trukme</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>Type</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>Unit</th>
{showPrices && <th className={`text-left p-2 ${palette.text} text-xs`}>Rate</th>}
{showPrices && <th className={`text-left p-2 ${palette.text} text-xs`}>Disc</th>}
{showPrices && <th className={`text-left p-2 ${palette.text} text-xs`}>Total</th>}
            <th className={`text-left p-2 ${palette.text} text-xs`}>Mgr Note</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>OP Note</th>
            <th className={`text-left p-2 ${palette.text} text-xs`}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {[...specs]
            .sort((a, b) => (a.code_number ?? 0) - (b.code_number ?? 0))
            .map((row) => {
              const isExpanded = expandedRowsCodes.has(row.id);
              return (
                <tr
                  key={row.id}
                  onClick={() => toggleRowExpandCodes(row.id)}
                  className={`border-b ${palette.border} cursor-pointer ${
                    row.code_omitted === 'O' ? 'bg-red-400/20' : ''
                  } ${isExpanded ? palette.accent : ''}`}
                >
                  <td className="p-2 text-xs">{row.code_number ?? '—'}</td>
                  <td className="p-2 text-xs">{row.sor_code}</td>
                  <td className="p-2 text-xs">{row.location}</td>
                  <td className="p-2 text-xs">
                    <div className={isExpanded ? '' : 'max-h-10 overflow-hidden'}>
                      {row.notes || '—'}
                    </div>
                  </td>
                  <td className="p-2 text-xs">
                    <div className={isExpanded ? '' : 'max-h-10 overflow-hidden'}>
                      {row.description}
                    </div>
                  </td>
                  <td className="p-2 text-xs">{row.quantity}</td>
                  <td className="p-2 text-xs">{row.trukme}</td>
                  <td className="p-2 text-xs">{row.type_of_works}</td>
                  <td className="p-2 text-xs">{row.unit}</td>
{showPrices && <td className="p-2 text-xs">£{row.rate.toFixed(2)}</td>}
{showPrices && <td className="p-2 text-xs">£{row.discount.toFixed(2)}</td>}
{showPrices && <td className="p-2 text-xs">£{row.total.toFixed(2)}</td>}
                  <td className="p-2 text-xs">
                    <div className={isExpanded ? '' : 'max-h-10 overflow-hidden'}>
                      <span className="text-yellow-500">
                        {row.manager_note || '—'}
                      </span>
                    </div>
                  </td>
                  <td className="p-2 text-xs">
                    <div className={isExpanded ? '' : 'max-h-10 overflow-hidden'}>
                      <span className="text-yellow-500">
                        {row.op_note || '—'}
                      </span>
                    </div>
                  </td>
                  <td className="p-2 space-y-1">
                    <button
                      className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-xs`}
                      onClick={(e) => { e.stopPropagation(); toggleRowExpandCodes(row.id); }}
                    >
                      {isExpanded ? 'Collapse' : 'Expand'}
                    </button>
                    <button
                      className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-xs`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditSor(row);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-xs`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openAmendModal(row);
                      }}
                    >
                      Amend
                    </button>
                    <button
                      className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-red-400 text-xs`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveClick(row);
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
    </div>
  </>
)}

{/* DOCUMENTS */}
{activeTab === 'documents' && (
  <div>
    {isLoadingDocs ? (
      <div className="text-center py-6">
        <LoadingSpinner size="md" />
      </div>
    ) : (
      <>
        {/* Dropzone */}
        <div
          className={`rounded-2xl p-8 text-center border-2 border-dashed transition-colors ${
            isDragging ? 'bg-white/5' : ''
          } ${palette.border}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <input
            type="file"
            id="fileUpload"
            className="hidden"
            onChange={handleSelectFile}
          />
          <label htmlFor="fileUpload" className="cursor-pointer block">
            <Upload className={`mx-auto h-12 w-12 mb-4 ${palette.subtle}`} />
            <p className="text-lg mb-2">Drag & drop files here, or click to select</p>
            <p className={`text-sm ${palette.subtle}`}>Supported: Images, PDFs, Docs</p>
          </label>
        </div>

        {/* Files list */}
        {documentFiles.length > 0 ? (
          <div className="space-y-4 mt-6">
            <h2 className="text-xl font-semibold">Files</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {documentFiles.map((doc) => (
                <div
                  key={doc.id}
                  className={`rounded-xl p-4 border ${palette.border} ${palette.card}`}
                >
                  <div className="flex items-center gap-3">
                    {doc.type.startsWith('image/') ? (
                      <ImageIcon className="h-6 w-6 text-primary" />
                    ) : (
                      <FileIcon className="h-6 w-6 text-primary" />
                    )}

                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{doc.customName}</p>
                      <p className={`text-sm ${palette.subtle}`}>
                        {doc.uploadedAt ? new Date(doc.uploadedAt).toLocaleString() : '—'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {doc.isUploading ? (
                        <div className="animate-pulse text-primary">
                          <Upload size={20} />
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => window.open(doc.url, '_blank')}
                            className={`p-2 rounded-full hover:bg-white/5 ${palette.subtle}`}
                            title="Open / Download"
                          >
                            <Download size={20} />
                          </button>

                          <button
                            onClick={() => handleDeleteDoc(doc)}
                            className={`p-2 rounded-full hover:bg-white/5 ${palette.subtle}`}
                            title="Delete"
                          >
                            <X size={20} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className={`${palette.subtle} text-center mt-4`}>No files uploaded yet.</p>
        )}
      </>
    )}
  </div>
)}

{/* PHOTOS TAB */}
{activeTab === 'photos' && (
  <div className="overflow-x-auto">
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className={`border-b ${palette.border}`}>
          <th className={`text-left p-2 ${palette.text} text-xs`}>Code #</th>
          <th className={`text-left p-2 ${palette.text} text-xs`}>SOR</th>
          <th className={`text-left p-2 ${palette.text} text-xs`}>Location</th>
          <th className={`text-left p-2 ${palette.text} text-xs`}>Notes</th>
          <th className={`text-left p-2 ${palette.text} text-xs`}>Description</th>
          <th className={`text-left p-2 ${palette.text} text-xs`}>QT</th>
          <th className={`text-left p-2 ${palette.text} text-xs`}>Unit</th>
          {showPrices && <th className={`text-left p-2 ${palette.text} text-xs`}>Total</th>}
          <th className={`text-left p-2 ${palette.text} text-xs`}>Mgr Note</th>
          <th className={`text-left p-2 ${palette.text} text-xs`}>OP Note</th>
          <th className={`text-left p-2 ${palette.text} text-xs`}>Checked By</th>
          <th className={`text-left p-2 ${palette.text} text-xs`}>Actions</th>
        </tr>
      </thead>
      <tbody>
        {[...specs]
          .sort((a, b) => {
            const nA = Number(a.code_number) || 0;
            const nB = Number(b.code_number) || 0;
            return nA - nB;
          })
          .map((row) => {
            const isExp = expandedRowsPhotos.has(row.id);
            const checker = checkedRows[row.id];
            return (
              <React.Fragment key={row.id}>
                <tr
                  onClick={(e) => { e.stopPropagation(); toggleRowExpandPhotos(row.id); }}
                  className={`border-b ${palette.border} ${
                    row.code_omitted === 'O'
                      ? 'bg-red-500/20'
                      : checker
                      ? 'bg-green-300/30'
                      : ''
                  } cursor-pointer`}
                >
                  <td className="p-2 text-xs">{row.code_number ?? '—'}</td>
                  <td className="p-2 text-xs">{row.sor_code}</td>
                  <td className="p-2 text-xs">{row.location}</td>
                  <td className="p-2 text-xs">
                    <div className={isExp ? '' : 'max-h-10 overflow-hidden'}>
                      {row.notes || '—'}
                    </div>
                  </td>
                  <td className="p-2 text-xs">
                    <div className={isExp ? '' : 'max-h-10 overflow-hidden'}>
                      {row.description}
                    </div>
                  </td>
                  <td className="p-2 text-xs">{row.quantity}</td>
                  <td className="p-2 text-xs">{row.unit}</td>
                  {showPrices && <td className="p-2 text-xs">£{row.total.toFixed(2)}</td>}
                  <td className="p-2 text-xs">
                    <div className={isExp ? '' : 'max-h-10 overflow-hidden'}>
                      <span className="text-yellow-500">{row.manager_note || '—'}</span>
                    </div>
                  </td>
                  <td className="p-2 text-xs">
                    <div className={isExp ? '' : 'max-h-10 overflow-hidden'}>
                      <span className="text-yellow-500">{row.op_note || '—'}</span>
                    </div>
                  </td>
                  <td className="p-2 text-xs">
                    {row.code_omitted === 'O' ? (
                      <span className="text-red-500 font-medium">Omitted</span>
                    ) : checker ? (
                      <div className="space-y-1">
                        <span className="font-bold">{checker}</span>
                        <button
                          className={`bg-black text-white border border-yellow-500 px-2 py-1 hover:bg-yellow-600 w-full text-xs`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleUncheck(row.id);
                          }}
                        >
                          Uncheck
                        </button>
                      </div>
                    ) : (
                      <button
                        className={`bg-black text-white border border-green-500 px-2 py-1 hover:bg-green-600 w-full text-xs`}
                        disabled={!(photos[row.id]?.afterNear?.length && photos[row.id]?.afterFar?.length)}
                        onClick={() => {
                          const p = photos[row.id] || {};
                          if (!p.afterNear?.length || !p.afterFar?.length) {
                            toast.error('Both After Near and After Far pictures must be uploaded before checking');
                            return;
                          }
                          handleChecked(row.id);
                        }}
                      >
                        Checked
                      </button>
                    )}
                  </td>
                  <td className="p-2 space-y-1">
                    <button
                      className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-xs`}
                      onClick={(e) => { e.stopPropagation(); toggleRowExpandPhotos(row.id); }}
                    >
                      {isExp ? 'Collapse' : 'Expand'}
                    </button>
<button
  className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-xs`}
  onClick={(e) => { 
    e.stopPropagation();
    console.log('Refresh clicked for:', row.id); // Debug log
    setRefreshingPhotos(prev => {
      const next = new Set(prev);
      next.add(row.id);
      console.log('Refreshing photos:', Array.from(next)); // Debug log
      return next;
    });
    setPhotoRefreshKey(Date.now());
  }}
>
  Refresh
</button>
                    <button
                      className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-xs`}
                      onClick={(e) => { e.stopPropagation(); openManagerNote(row); }}
                    >
                      Edit Note
                    </button>
                  </td>
                </tr>

                {isExp && (
                  <tr className={checker ? 'bg-green-300/30' : ''}>
                    <td colSpan={12} className="p-3 space-y-4">
{(['before','afterNear','afterFar','during'] as const).map((type) => {
  const isLoadingPhotos = refreshingPhotos.has(row.id) || (expandedRowsPhotos.has(row.id) && !photos[row.id]);
  const photoList = photos[row.id]?.[type] || [];
  
  return (
    <div key={type}>
      <div className="flex items-center justify-between mb-1">
        <h4 className={`${palette.text} text-sm font-medium`}>
          {type === 'before'
            ? 'Before:'
            : type === 'afterNear'
            ? 'Mid-Process:'
            : type === 'afterFar'
            ? 'After:'
            : 'During:'}
        </h4>
        <button
          className={`${palette.text} hover:opacity-70`}
          title="Upload new"
          onClick={() => openUploadModal(row.id, type)}
        >
          <Plus size={16} />
        </button>
      </div>
      <div className="flex flex-wrap min-h-[200px]">
        {isLoadingPhotos ? (
          <div className="w-48 h-48 m-1 flex items-center justify-center">
            <LoadingSpinner size="md" />
          </div>
        ) : photoList.length > 0 ? (
          photoList.map((photo, i) => (
            <div key={i} className="relative w-48 h-48 m-1">
              <button
                className="absolute top-1 right-1 z-10 bg-black/50 rounded-full p-1 text-red-500 hover:text-red-300"
                onClick={(e) => {
                  e.stopPropagation();
                  openDeleteModal(row.id, type, photo);
                }}
              >
                ✕
              </button>
              <Thumbnail
                src={photo.url}
                alt={`${type} ${i+1}`}
                onClick={() => openLightbox(photos[row.id]?.[type] || [], i)}
              />
            </div>
          ))
        ) : (
          <span className={`text-xs ${palette.subtle}`}>No images</span>
        )}
      </div>
    </div>
  );
})}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
      </tbody>
    </table>
  </div>
)}

{/* EXTRA WORKS / NOTES TAB */}
{activeTab === 'notes' && (
  <div className="space-y-6">
    {/* Submit Extras Button */}
    <div className="flex justify-end mb-4">
      <Button onClick={() => navigate(`/manager/jobs/${job.id}/submit-extra`)}>
        <Plus size={16} className="mr-2" /> Submit Extra
      </Button>
    </div>

    {/* ──────────────────── Pending Extras (YELLOW) ──────────────────── */}
    <SectionCard palette={palette} className="bg-yellow-500/10 border-yellow-400/30">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-semibold">
          Pending Extras ({pendingExtras.length})
        </h3>

        <div className="flex flex-col items-end space-y-2">
          {pendingExtras.length > 0 && (
            <>
              {showPrices && (
                <div className={`text-sm ${palette.subtle} space-y-1 text-right`}>
                  <div>
                    Total Rate: £
                    {pendingExtras
                      .reduce((sum, item) => sum + (item.schedule?.price || 0) * item.quantity, 0)
                      .toFixed(2)}
                  </div>
                  <div>
                    Total Discount: £
                    {pendingExtras
                      .reduce((sum, item) => sum + (item.discount || 0) * item.quantity, 0)
                      .toFixed(2)}
                  </div>
                  <div className="font-semibold">
                    Total: £
                    {pendingExtras
                      .reduce((sum, item) => sum + (item.total || 0), 0)
                      .toFixed(2)}
                  </div>
                </div>
              )}

              <div className="flex space-x-2">
                <Button
                  variant="ghost"
                  onClick={() => generateAndDownloadExcelForExtraWorksGroup(pendingExtras)}
                  className="hover:bg-white/5"
                >
                  <FileIcon size={16} className="mr-2" />
                  Download Excel
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => generateAndDownloadPdfForExtraWorksGroup(pendingExtras)}
                  className="hover:bg-white/5"
                >
                  <Download size={16} className="mr-2" />
                  Download PDF
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      {pendingExtras.length === 0 ? (
        <p className={`${palette.subtle} italic`}>No pending extra works.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className={`border-b ${palette.border}`}>
                {[
                  'SOR Code','Location','Notes','Description','QT',
                  'Trukme','Type','Unit',...(showPrices ? ['Rate','Discount','Total'] : []),'Actions',
                ].map((h) => (
                  <th key={h} className={`text-left p-2 ${palette.text} text-xs`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pendingExtras.map((item) => {
                const isExp = expandedRowsExtra.has(item.id);
                return (
                  <React.Fragment key={item.id}>
                    <tr
                      className={`border-b ${palette.border} cursor-pointer hover:bg-white/5`}
                      onClick={() => toggleExtraRow(item.id)}
                    >
                      <td className="p-2 text-xs">{item.sor_code}</td>
                      <td className="p-2 text-xs">{item.location}</td>
                      <td className="p-2 text-xs">{item.note || '-'}</td>
                      <td className="p-2 text-xs">{item.schedule?.full_description || '-'}</td>
                      <td className="p-2 text-xs">{item.quantity}</td>
                      <td className="p-2 text-xs">{item.schedule?.time || '-'}</td>
                      <td className="p-2 text-xs">{item.schedule?.type_of_works || '-'}</td>
                      <td className="p-2 text-xs">{item.schedule?.unit || '-'}</td>
                      {showPrices && <td className="p-2 text-xs">£{(item.schedule?.price || 0).toFixed(2)}</td>}
                      {showPrices && <td className="p-2 text-xs">£{item.discount.toFixed(2)}</td>}
                      {showPrices && <td className="p-2 text-xs">£{item.total.toFixed(2)}</td>}
                      <td className="p-2 space-y-1">
                        <button
                          className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-xs`}
                          onClick={(e) => { e.stopPropagation(); openEditExtraWorkModal(item); }}
                        >
                          Edit
                        </button>
                        <button
                          className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-xs`}
                          onClick={(e) => { e.stopPropagation(); openAssignModal(item); }}
                        >
                          Approve
                        </button>
                        <button
                          className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 text-xs`}
                          onClick={(e) => { e.stopPropagation(); handleRejectExtraWork(item); }}
                        >
                          Reject
                        </button>
                      </td>
                    </tr>

                    {isExp && (
                      <tr>
                        <td colSpan={12} className="p-2">
                          <div className="flex flex-wrap gap-2">
                            {item.attachments.length ? (
                              item.attachments.map((att, idx) => (
                                <div key={att.id} className="relative w-48 h-48 m-1">
                                  <button
                                    className="absolute top-1 right-1 z-10 bg-black/50 rounded-full p-1 text-red-500 hover:text-red-300"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      // Delete extra work attachment
                                      setDeleteInfo({
                                        specId: item.id,
                                        type: 'before',
                                        url: att.image_url,
                                        path: att.image_url.split('job-images/')[1] || att.image_url
                                      });
                                      setShowDeleteModal(true);
                                    }}
                                  >
                                    ✕
                                  </button>
                                  <Thumbnail
                                    src={att.image_url}
                                    alt={`Extra work ${idx + 1}`}
                                    onClick={() => {
                                      const images = item.attachments.map(a => ({
                                        url: a.image_url,
                                        path: a.image_url
                                      }));
                                      openLightbox(images, idx);
                                    }}
                                  />
                                </div>
                              ))
                            ) : (
                              <span className={`text-xs ${palette.subtle}`}>No attachments</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>

    {/* ──────────────────── Approved Extras (GREEN) ──────────────────── */}
    <SectionCard palette={palette} className="bg-green-500/10 border-green-400/30">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-semibold">
          Approved Extras ({approvedExtras.length})
        </h3>

        <div className="flex flex-col items-end space-y-2">
          {approvedExtras.length > 0 && (
            <>
              {showPrices && (
                <div className={`text-sm ${palette.subtle} space-y-1 text-right`}>
                  <div>
                    Total Rate: £
                    {approvedExtras
                      .reduce((sum, item) => sum + (item.schedule?.price || 0) * item.quantity, 0)
                      .toFixed(2)}
                  </div>
                  <div>
                    Total Discount: £
                    {approvedExtras
                      .reduce((sum, item) => sum + (item.discount || 0) * item.quantity, 0)
                      .toFixed(2)}
                  </div>
                  <div className="font-semibold">
                    Total: £
                    {approvedExtras
                      .reduce((sum, item) => sum + (item.total || 0), 0)
                      .toFixed(2)}
                  </div>
                </div>
              )}

              <div className="flex space-x-2">
                <Button
                  variant="ghost"
                  onClick={() => generateAndDownloadExcelForExtraWorksGroup(approvedExtras)}
                  className="hover:bg-white/5"
                >
                  <FileIcon size={16} className="mr-2" />
                  Download Excel
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => generateAndDownloadPdfForExtraWorksGroup(approvedExtras)}
                  className="hover:bg-white/5"
                >
                  <Download size={16} className="mr-2" />
                  Download PDF
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      {approvedExtras.length === 0 ? (
        <p className={`${palette.subtle} italic`}>No approved extra works.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className={`border-b ${palette.border}`}>
                {[
                  'SOR Code','Location','Notes','Description','QT',
                  'Trukme','Type','Unit',...(showPrices ? ['Rate','Discount','Total'] : []),'Actions',
                ].map((h) => (
                  <th key={h} className={`text-left p-2 ${palette.text} text-xs`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {approvedExtras.map((item) => {
                const isExp = expandedRowsExtra.has(item.id);
                return (
                  <React.Fragment key={item.id}>
                    <tr
                      className={`border-b ${palette.border} cursor-pointer hover:bg-white/5`}
                      onClick={() => toggleExtraRow(item.id)}
                    >
                      <td className="p-2 text-xs">{item.sor_code}</td>
                      <td className="p-2 text-xs">{item.location}</td>
                      <td className="p-2 text-xs">{item.note || '-'}</td>
                      <td className="p-2 text-xs">{item.schedule?.full_description || '-'}</td>
                      <td className="p-2 text-xs">{item.quantity}</td>
                      <td className="p-2 text-xs">{item.schedule?.time || '-'}</td>
                      <td className="p-2 text-xs">{item.schedule?.type_of_works || '-'}</td>
                      <td className="p-2 text-xs">{item.schedule?.unit || '-'}</td>
                      {showPrices && <td className="p-2 text-xs">£{(item.schedule?.price || 0).toFixed(2)}</td>}
                      {showPrices && <td className="p-2 text-xs">£{item.discount.toFixed(2)}</td>}
                      {showPrices && <td className="p-2 text-xs">£{item.total.toFixed(2)}</td>}
                      <td className="p-2">
                        <span className="capitalize text-xs">{item.status}</span>
                        <button
                          className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 mt-1 text-xs`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setItemToRemove(item);
                            setShowRemoveApprovedModal(true);
                          }}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>

                    {isExp && (
                      <tr>
                        <td colSpan={12} className="p-2">
                          <div className="flex flex-wrap gap-2">
                            {item.attachments.length ? (
                              item.attachments.map((att, idx) => (
                                <div key={att.id} className="relative w-48 h-48 m-1">
                                  <Thumbnail
                                    src={att.image_url}
                                    alt={`Approved extra ${idx + 1}`}
                                    onClick={() => {
                                      const images = item.attachments.map(a => ({
                                        url: a.image_url,
                                        path: a.image_url
                                      }));
                                      openLightbox(images, idx);
                                    }}
                                  />
                                </div>
                              ))
                            ) : (
                              <span className={`text-xs ${palette.subtle}`}>No attachments</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>

    {/* ──────────────────── Rejected Extras (RED) ──────────────────── */}
    <SectionCard palette={palette} className="bg-red-500/10 border-red-400/30">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-xl font-semibold">
          Rejected Extras ({rejectedExtras.length})
        </h3>

        {rejectedExtras.length > 0 && showPrices && (
          <div className={`text-sm ${palette.subtle} space-y-1 text-right`}>
            <div>
              Total Rate: £
              {rejectedExtras
                .reduce((sum, item) => sum + (item.schedule?.price || 0) * item.quantity, 0)
                .toFixed(2)}
            </div>
            <div>
              Total Discount: £
              {rejectedExtras
                .reduce((sum, item) => sum + (item.discount || 0) * item.quantity, 0)
                .toFixed(2)}
            </div>
            <div className="font-semibold">
              Total: £
              {rejectedExtras
                .reduce((sum, item) => sum + (item.total || 0), 0)
                .toFixed(2)}
            </div>
          </div>
        )}
      </div>

      {rejectedExtras.length === 0 ? (
        <p className={`${palette.subtle} italic`}>No rejected extra works.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className={`border-b ${palette.border}`}>
                {[
                  'SOR Code','Location','Notes','Description','QT',
                  'Trukme','Type','Unit',...(showPrices ? ['Rate','Discount','Total'] : []),'Actions',
                ].map((h) => (
                  <th key={h} className={`text-left p-2 ${palette.text} text-xs`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rejectedExtras.map((item) => {
                const isExp = expandedRowsExtra.has(item.id);
                return (
                  <React.Fragment key={item.id}>
                    <tr
                      className={`border-b ${palette.border} cursor-pointer hover:bg-white/5`}
                      onClick={() => toggleExtraRow(item.id)}
                    >
                      <td className="p-2 text-xs">{item.sor_code}</td>
                      <td className="p-2 text-xs">{item.location}</td>
                      <td className="p-2 text-xs">{item.note || '-'}</td>
                      <td className="p-2 text-xs">{item.schedule?.full_description || '-'}</td>
                      <td className="p-2 text-xs">{item.quantity}</td>
                      <td className="p-2 text-xs">{item.schedule?.time || '-'}</td>
                      <td className="p-2 text-xs">{item.schedule?.type_of_works || '-'}</td>
                      <td className="p-2 text-xs">{item.schedule?.unit || '-'}</td>
                      {showPrices && <td className="p-2 text-xs">£{(item.schedule?.price || 0).toFixed(2)}</td>}
                      {showPrices && <td className="p-2 text-xs">£{item.discount.toFixed(2)}</td>}
                      {showPrices && <td className="p-2 text-xs">£{item.total.toFixed(2)}</td>}
                      <td className="p-2">
                        <span className="capitalize text-xs">{item.status}</span>
                        <button
                          className={`w-full bg-black text-white border ${palette.border} px-2 py-1 hover:bg-white/10 mt-1 text-xs`}
                          onClick={(e) => { e.stopPropagation(); handleUndoRejectedExtraWork(item); }}
                        >
                          Undo
                        </button>
                      </td>
                    </tr>

                    {isExp && (
                      <tr>
                        <td colSpan={12} className="p-2">
                          <div className="flex flex-wrap gap-2">
                            {item.attachments.length ? (
                              item.attachments.map((att, idx) => (
                                <div key={att.id} className="relative w-48 h-48 m-1">
                                  <Thumbnail
                                    src={att.image_url}
                                    alt={`Rejected extra ${idx + 1}`}
                                    onClick={() => {
                                      const images = item.attachments.map(a => ({
                                        url: a.image_url,
                                        path: a.image_url
                                      }));
                                      openLightbox(images, idx);
                                    }}
                                  />
                                </div>
                              ))
                            ) : (
                              <span className={`text-xs ${palette.subtle}`}>No attachments</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>

    {/* ──────────────────── Amended Codes ──────────────────── */}
    {amendedSpecs.length > 0 && (
      <SectionCard palette={palette}>
        <h3 className="font-semibold mb-3">Amended Codes ({amendedSpecs.length})</h3>
        <div className="space-y-3">
          {amendedSpecs.map((orig) => {
            const isOpen = expandedAmendedRows.has(orig.id);
            const replacement = replacementsMap[orig.id];

            return (
              <div key={orig.id} className={`rounded-lg border ${palette.border} bg-red-500/20 p-4`}>
                <div
                  className="flex items-center justify-between gap-3 cursor-pointer"
                  onClick={() => toggleAmendedRow(orig.id)}
                >
                  <div className="grid md:grid-cols-6 gap-3 text-sm">
                    <div>
                      <div className="opacity-60">SOR</div>
                      <div className="font-medium">{orig.sor_code}</div>
                    </div>
                    <div>
                      <div className="opacity-60">Location</div>
                      <div className="font-medium">{orig.location}</div>
                    </div>
                    <div className="md:col-span-2">
                      <div className="opacity-60">Description</div>
                      <div className="font-medium line-clamp-2">{orig.description}</div>
                    </div>
                    <div>
                      <div className="opacity-60">Qty</div>
                      <div className="font-medium">{orig.quantity}</div>
                    </div>
                    <div>
                      <div className="opacity-60">Total</div>
                      <div className="font-medium">£{(orig.total ?? 0).toFixed(2)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleUndoAmendedCode(orig.id);
                      }}
                      className="hover:bg-white/5 text-blue-400"
                    >
                      Undo
                    </Button>
                    <Button variant="ghost" className="hover:bg-white/5">
                      {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </Button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
                    {replacement ? (
                      <>
                        <p className="text-sm">
                          <strong>Replaced by:</strong>{' '}
                          <span className="text-emerald-400">
                            {replacement.sor_code}
                          </span>{' '}
                          — {replacement.description}
                        </p>
                        <div className="grid md:grid-cols-6 gap-3 text-xs">
                          <div>
                            <div className="font-semibold opacity-60">Location</div>
                            <div>{replacement.location}</div>
                          </div>
                          <div>
                            <div className="font-semibold opacity-60">Qty</div>
                            <div>{replacement.quantity}</div>
                          </div>
                          <div>
                            <div className="font-semibold opacity-60">Unit</div>
                            <div>{replacement.unit}</div>
                          </div>
                          <div>
                            <div className="font-semibold opacity-60">Rate</div>
                            <div>£{replacement.rate.toFixed(2)}</div>
                          </div>
                          <div>
                            <div className="font-semibold opacity-60">Discount</div>
                            <div>£{replacement.discount.toFixed(2)}</div>
                          </div>
                          <div>
                            <div className="font-semibold opacity-60">Total</div>
                            <div>£{replacement.total.toFixed(2)}</div>
                          </div>
                        </div>
                        {replacement.notes && (
                          <p className="text-xs opacity-80">
                            <strong>Notes:</strong> {replacement.notes}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-sm opacity-80">
                        This code was marked as <strong>omitted</strong>. No
                        replacement has been approved yet.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ---------- MODALS ---------- */}

      {/* Complete job */}
      <ConfirmModal
        isOpen={showCompleteModal}
        onCancel={() => setShowCompleteModal(false)}
        onConfirm={handleCompleteJob}
        confirmText={isCompleting ? 'Completing…' : 'Yes, complete job'}
        title="Complete this job?"
        message="This will mark the job as completed and remove it from the Liveboard."
        palette={palette}
      />

      {/* Resume job */}
      <ConfirmModal
        isOpen={showResumeModal}
        onCancel={() => setShowResumeModal(false)}
        onConfirm={handleResumeJob}
        confirmText={isResuming ? 'Resuming…' : 'Yes, resume job'}
        title="Resume this job?"
        message="This will put the job back onto the Liveboard."
        palette={palette}
      />

      {/* Remove spec */}
      <ConfirmModal
        isOpen={showRemoveModal}
        onCancel={() => setShowRemoveModal(false)}
        onConfirm={confirmRemoveSpec}
        confirmText="Remove"
        title="Remove SOR?"
        message="This will permanently delete the selected SOR item from this job."
        palette={palette}
      />
      {/* Remove Approved Extra Work */}
<ConfirmModal
  isOpen={showRemoveApprovedModal}
  onCancel={() => {
    setShowRemoveApprovedModal(false);
    setItemToRemove(null);
  }}
  onConfirm={() => itemToRemove && handleRemoveApprovedExtraWork(itemToRemove)}
  confirmText="Remove"
  title="Remove approved extra work?"
  message="This will delete the approved extra work record."
  palette={palette}
/>

      {/* Delete photo */}
      <ConfirmModal
        isOpen={showDeleteModal}
        onCancel={cancelDelete}
        onConfirm={confirmDelete}
        confirmText="Delete"
        title="Delete image?"
        message="This will delete the image from storage."
        palette={palette}
      />

      {/* Image upload */}
<ImageUploadModal
  isOpen={showImageUploadModal}
  onClose={cancelUpload}
  onConfirm={confirmUpload}
  onFile={setSelectedImageFile}
  onBatchFilesSelected={(files) => {
    setShowImageUploadModal(false); // Close upload modal first
    setDuringUploadFiles(files);
    // Small delay to ensure modal transition
    setTimeout(() => setShowDuringPreviewModal(true), 100);
  }}
  uploadType={uploadInfo?.type === 'during' ? 'batch' : 'single'}
  selectedFile={selectedImageFile}
  palette={palette}
/>


      {/* Upload document modal */}
      <UploadModal
        isOpen={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        onUpload={handleUploadDoc}
        selectedFile={selectedDocFile}
        palette={palette}
      />

{/* During Preview Modal */}
{showDuringPreviewModal && duringUploadFiles.length > 0 && (
  <EnhancedModal
    isOpen={showDuringPreviewModal}
    onClose={() => {
      setShowDuringPreviewModal(false);
      setDuringUploadFiles([]);
      setUploadInfo(null);
      setShowImageUploadModal(false);
    }}
    title="Preview DURING Images"
    palette={palette}
    maxWidth="max-w-3xl"
  >
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-2 max-h-[60vh] overflow-y-auto">
        {duringUploadFiles.map((file, index) => (
          <DuringPreviewImage
            key={index}
            file={file}
            index={index}
            onRemove={(idx) => {
              setDuringUploadFiles(prev => prev.filter((_, i) => i !== idx));
            }}
          />
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          onClick={() => {
            setShowDuringPreviewModal(false);
            setDuringUploadFiles([]);
            setUploadInfo(null);
            setShowImageUploadModal(false);
          }}
          className="hover:bg-white/5"
        >
          Cancel
        </Button>
        <Button
          onClick={() => {
            setShowDuringPreviewModal(false);
            setShowImageUploadModal(false);
            handleBatchDuringUpload(duringUploadFiles);
          }}
          disabled={duringUploadFiles.length === 0}
        >
          Confirm Upload
        </Button>
      </div>
    </div>
  </EnhancedModal>
)}

{/* Upload Progress Modal */}
{showUploadProgressModal && uploadProgress && (
  <EnhancedModal
    isOpen={showUploadProgressModal}
    onClose={() => {}}
    title="Uploading Images"
    palette={palette}
  >
    <div className="space-y-4">
      <p className="text-white">
        Uploading {uploadProgress.current} of {uploadProgress.total}
      </p>
      <div className="flex justify-center">
        <LoadingSpinner size="lg" />
      </div>
    </div>
  </EnhancedModal>
)}

{/* Upload Result Modal */}
{showUploadResultModal && uploadProgress && (
  <EnhancedModal
    isOpen={showUploadResultModal}
    onClose={() => setShowUploadResultModal(false)}
    title={uploadProgress.failed.length === 0 ? 'Upload Complete' : 'Upload Completed with Errors'}
    palette={palette}
  >
    <div className="space-y-4">
      {uploadProgress.failed.length === 0 ? (
        <p className="text-white">All images uploaded successfully.</p>
      ) : (
        <>
          <p className="text-white">
            {uploadProgress.total - uploadProgress.failed.length} succeeded, {uploadProgress.failed.length} failed.
          </p>
          <div className="mt-4">
            <h3 className="text-lg text-red-500 mb-2">Failed Images:</h3>
            <div className="grid grid-cols-4 gap-2 max-h-[40vh] overflow-y-auto">
              {uploadProgress.failed.map((f, index) => {
                const previewUrl = URL.createObjectURL(f.file);
                return (
                  <div key={index} className="relative w-24 h-24">
                    <img
                      src={previewUrl}
                      alt={`Failed ${index + 1}`}
                      className="object-cover w-full h-full rounded"
                    />
                    <div className="absolute bottom-0 left-0 bg-red-500 text-white text-xs p-1">
                      {f.error}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
      <div className="flex justify-end gap-2">
        {uploadProgress.failed.length > 0 && (
          <Button
            onClick={() => {
              handleBatchDuringUpload(uploadProgress.failed.map(f => f.file));
              setShowUploadResultModal(false);
            }}
            variant="secondary"
          >
            Retry Failed
          </Button>
        )}
        <Button onClick={() => setShowUploadResultModal(false)}>Close</Button>
      </div>
    </div>
  </EnhancedModal>
)}

      {/* Preview document */}
      <PreviewModal file={previewFile} onClose={() => setPreviewFile(null)} palette={palette} />
      {/* Image Lightbox */}
      {lightboxOpen && (
        <ImageLightbox
          images={lightboxImages}
          currentIndex={lightboxIndex}
          onClose={closeLightbox}
          onNext={nextImage}
          onPrev={prevImage}
          palette={palette}
        />
      )}

      {/* Edit start date */}
      <EnhancedModal
        isOpen={showEditStartDate}
        onClose={() => setShowEditStartDate(false)}
        title="Edit start date"
        palette={palette}
      >
        <div className="space-y-4">
<input
  type="date"
  value={startDateValue}
  onChange={(e) => setStartDateValue(e.target.value)}
  className={`w-full px-4 py-3 rounded-lg border ${palette.border} bg-transparent [color-scheme:dark]`}
  style={{ colorScheme: 'dark' }}
/>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowEditStartDate(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={confirmStartDate}>Save</Button>
          </div>
        </div>
      </EnhancedModal>

      {/* Edit end date */}
      <EnhancedModal
        isOpen={showEditEndDate}
        onClose={() => setShowEditEndDate(false)}
        title="Edit end date"
        palette={palette}
      >
        <div className="space-y-4">
<input
  type="date"
  value={endDateValue}
  onChange={(e) => setEndDateValue(e.target.value)}
  className={`w-full px-4 py-3 rounded-lg border ${palette.border} bg-transparent [color-scheme:dark]`}
  style={{ colorScheme: 'dark' }}
/>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowEditEndDate(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={confirmEndDate}>Save</Button>
          </div>
        </div>
      </EnhancedModal>

      {/* Edit job number */}
      <EnhancedModal isOpen={showEditJobNumber} onClose={() => setShowEditJobNumber(false)} title="Edit job number" palette={palette}>
        <div className="space-y-4">
          <input
            type="text"
            value={jobNumberValue}
            onChange={(e) => setJobNumberValue(e.target.value)}
            className={`w-full px-4 py-3 rounded-lg border ${palette.border} bg-transparent`}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowEditJobNumber(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={confirmJobNumber}>Save</Button>
          </div>
        </div>
      </EnhancedModal>

      {/* Edit address */}
      <EnhancedModal isOpen={showEditAddress} onClose={() => setShowEditAddress(false)} title="Edit address" palette={palette}>
        <div className="space-y-4">
          <input
            type="text"
            value={addressValue}
            onChange={(e) => setAddressValue(e.target.value)}
            className={`w-full px-4 py-3 rounded-lg border ${palette.border} bg-transparent`}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowEditAddress(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={confirmAddress}>Save</Button>
          </div>
        </div>
      </EnhancedModal>

      {/* Edit keysafe */}
      <EnhancedModal isOpen={showEditKeysafe} onClose={() => setShowEditKeysafe(false)} title="Edit keysafe" palette={palette}>
        <div className="space-y-4">
          <input
            type="text"
            value={keysafeValue}
            onChange={(e) => setKeysafeValue(e.target.value)}
            className={`w-full px-4 py-3 rounded-lg border ${palette.border} bg-transparent`}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowEditKeysafe(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={confirmKeysafe}>Save</Button>
          </div>
        </div>
      </EnhancedModal>

      {/* Edit surveyor */}
      <EnhancedModal isOpen={showEditSurveyor} onClose={() => setShowEditSurveyor(false)} title="Edit surveyor" palette={palette}>
        <div className="space-y-4">
          <input
            type="text"
            value={surveyorValue}
            onChange={(e) => setSurveyorValue(e.target.value)}
            className={`w-full px-4 py-3 rounded-lg border ${palette.border} bg-transparent`}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowEditSurveyor(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={confirmSurveyor}>Save</Button>
          </div>
        </div>
      </EnhancedModal>

      {/* Edit additional info */}
      <EnhancedModal
        isOpen={showEditAdditionalInfo}
        onClose={() => setShowEditAdditionalInfo(false)}
        title="Edit additional info"
        palette={palette}
      >
        <div className="space-y-4">
          <textarea
            value={additionalInfoValue}
            onChange={(e) => setAdditionalInfoValue(e.target.value)}
            className={`w-full px-4 py-3 rounded-lg border ${palette.border} bg-transparent`}
            rows={6}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowEditAdditionalInfo(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={confirmAdditionalInfo}>Save</Button>
          </div>
        </div>
      </EnhancedModal>

      {/* Manager note */}
      <EnhancedModal
        isOpen={showManagerNoteModal}
        onClose={() => setShowManagerNoteModal(false)}
        title="Manager note"
        palette={palette}
      >
        <div className="space-y-4">
          <textarea
            value={editedManagerNote}
            onChange={(e) => setEditedManagerNote(e.target.value)}
            className={`w-full px-4 py-3 rounded-lg border ${palette.border} bg-transparent`}
            rows={6}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowManagerNoteModal(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={confirmManagerNote}>Save</Button>
          </div>
        </div>
      </EnhancedModal>

{/* Add/Edit SOR */}
      <EnhancedModal
        isOpen={showSorModal}
        onClose={() => setShowSorModal(false)}
        title={sorMode === 'add' ? 'Add SOR' : 'Edit SOR'}
        palette={palette}
        maxWidth="max-w-3xl"
      >
        <div className="grid md:grid-cols-2 gap-4">
          <div className="relative">
            <label className="text-xs opacity-70">SOR Code</label>
            <input
              value={sorForm.sor_code}
              onChange={(e) => handleSorModalCodeChange(e.target.value)}
              onFocus={() => {
                if (sorForm.sor_code && sorCodeSuggestions.length > 0) {
                  setShowSorSuggestions(true);
                }
              }}
              onBlur={() => {
                setTimeout(() => setShowSorSuggestions(false), 200);
              }}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              placeholder="e.g. 01234"
              autoComplete="off"
            />
            {showSorSuggestions && sorCodeSuggestions.length > 0 && (
              <div className={`absolute z-50 w-full mt-1 rounded-lg border ${palette.border} bg-black shadow-lg max-h-60 overflow-auto`}>
                {sorCodeSuggestions.map((suggestion, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => selectSorCodeSuggestion(suggestion.sor_code)}
                    className={`w-full text-left px-4 py-3 hover:bg-white/10 transition-colors border-b ${palette.border} last:border-b-0`}
                  >
                    <div className="font-medium text-white">{suggestion.sor_code}</div>
                    <div className={`text-xs ${palette.subtle} truncate`}>{suggestion.full_description}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="text-xs opacity-70">Location</label>
            <input
              value={sorForm.location}
              onChange={(e) => handleSorModalFieldChange('location', e.target.value)}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              placeholder="Location"
            />
          </div>
          <div>
            <label className="text-xs opacity-70">Quantity</label>
            <input
              type="number"
              value={sorForm.quantity || ''}
              onChange={(e) => handleSorModalFieldChange('quantity', Number(e.target.value) || 0)}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              min={0}
            />
          </div>
          <div>
            <label className="text-xs opacity-70">Discount %</label>
            <input
              type="number"
              step="0.1"
              value={Number(round(sorForm.discountRate, 2))}
              onChange={(e) => handleSorModalFieldChange('discountRate', Number(e.target.value) || 0)}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              min={0}
            />
          </div>
          <div>
            <label className="text-xs opacity-70">Rate (£)</label>
            <input
              type="number"
              step="0.01"
              value={sorForm.rate}
              onChange={(e) => handleSorModalFieldChange('rate', Number(e.target.value) || 0)}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              min={0}
            />
          </div>
          <div>
            <label className="text-xs opacity-70">Unit</label>
            <input
              value={sorForm.unit}
              onChange={(e) => handleSorModalFieldChange('unit', e.target.value)}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs opacity-70">Description</label>
            <textarea
              value={sorForm.description}
              onChange={(e) => handleSorModalFieldChange('description', e.target.value)}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              rows={3}
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs opacity-70">Notes</label>
            <textarea
              value={sorForm.notes}
              onChange={(e) => handleSorModalFieldChange('notes', e.target.value)}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              rows={2}
            />
          </div>
          <div className="md:col-span-2 grid grid-cols-3 gap-4 text-sm">
            <div>
              <div className="opacity-60">Discount</div>
              <div className="font-semibold">£{sorForm.discount.toFixed(2)}</div>
            </div>
            <div>
              <div className="opacity-60">Duration (trukme)</div>
              <div className="font-semibold">{sorForm.trukme || 0}</div>
            </div>
            <div>
              <div className="opacity-60">Total</div>
              <div className="font-semibold">£{sorForm.total.toFixed(2)}</div>
            </div>
          </div>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowSorModal(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button 
              onClick={handleSorModalConfirm}
              disabled={!isSorFormValid || sorForm.quantity <= 0}
            >
              {sorMode === 'add' ? 'Add' : 'Save'}
            </Button>
          </div>
        </div>
      </EnhancedModal>

{/* Amend SOR */}
    <EnhancedModal
  isOpen={showAmendModal}
  onClose={() => setShowAmendModal(false)}
  title="Amend SOR"
  palette={palette}
  maxWidth="max-w-4xl"
>
  {!amendTarget ? null : (
    <div className="space-y-4">
      <div className="text-sm opacity-80">
        Original: <span className="font-semibold">{amendTarget.sor_code}</span> × {amendTarget.quantity} — {amendTarget.description}
      </div>
      <div className="flex items-center gap-4">
        <label className="inline-flex items-center gap-2">
          <input
            type="radio"
            checked={amendForm.mode === 'remove'}
            onChange={() => setAmendForm((f) => ({ ...f, mode: 'remove' }))}
          />
          <span>Omit original SOR</span>
        </label>
        <label className="inline-flex items-center gap-2">
          <input
            type="radio"
            checked={amendForm.mode === 'replace'}
            onChange={() => setAmendForm((f) => ({ ...f, mode: 'replace' }))}
          />
          <span>Replace with another SOR</span>
        </label>
      </div>

      {amendForm.mode === 'replace' && (
        <div className="space-y-4">
          <div className="relative">
            <label className="text-xs opacity-70">Replacement SOR Code</label>
            <input
              value={amendForm.replacement.sor_code}
              onChange={(e) => handleAmendCodeChange(e.target.value)}
              onFocus={() => {
                if (amendForm.replacement.sor_code && amendSorSuggestions.length > 0) {
                  setShowAmendSuggestions(true);
                }
              }}
              onBlur={() => {
                setTimeout(() => setShowAmendSuggestions(false), 200);
              }}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              placeholder="e.g. 01234"
              autoComplete="off"
            />
            {amendLookupMsg && (
              <p className="text-xs text-yellow-500 mt-1">{amendLookupMsg}</p>
            )}
            {showAmendSuggestions && amendSorSuggestions.length > 0 && (
              <div className={`absolute z-50 w-full mt-1 rounded-lg border ${palette.border} bg-black shadow-lg max-h-60 overflow-auto`}>
                {amendSorSuggestions.map((suggestion, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => selectAmendSorSuggestion(suggestion.sor_code)}
                    className={`w-full text-left px-4 py-3 hover:bg-white/10 transition-colors border-b ${palette.border} last:border-b-0`}
                  >
                    <div className="font-medium text-white">{suggestion.sor_code}</div>
                    <div className={`text-xs ${palette.subtle} truncate`}>{suggestion.full_description}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
          
          <div>
            <label className="text-xs opacity-70">Quantity</label>
            <input
              type="number"
              value={amendForm.replacement.quantity || ''}
              onChange={(e) => {
                const qty = Number(e.target.value) || 0;
                setAmendForm((f) => {
                  const disc = (f.replacement.rate * (f.replacement.discountRate ?? 6.5)) / 100;
                  return {
                    ...f,
                    replacement: {
                      ...f.replacement,
                      quantity: qty,
                      discount: disc,
                      total: qty * (f.replacement.rate + disc),
                    },
                  };
                });
              }}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              min={0}
            />
          </div>
          
          <div>
            <label className="text-xs opacity-70">Discount %</label>
            <input
              type="number"
              step="0.1"
              value={Number(round(amendForm.replacement.discountRate, 2))}
              onChange={(e) => {
                const dRate = Number(e.target.value) || 0;
                setAmendForm((f) => {
                  const disc = (f.replacement.rate * round(dRate, 2)) / 100;
                  return {
                    ...f,
                    replacement: {
                      ...f.replacement,
                      discountRate: dRate,
                      discount: disc,
                      total: f.replacement.quantity * (f.replacement.rate + disc),
                    },
                  };
                });
              }}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              min={0}
            />
          </div>
          
          {/* Read-only fields */}
          <div>
            <label className="text-xs opacity-70">Rate (£)</label>
            <input
              type="text"
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
              value={(amendForm.replacement.rate ?? 0).toFixed(2)}
              disabled
            />
          </div>
          <div>
            <label className="text-xs opacity-70">Discount (£)</label>
            <input
              type="text"
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
              value={(amendForm.replacement.discount ?? 0).toFixed(2)}
              disabled
            />
          </div>
          <div>
            <label className="text-xs opacity-70">Total (£)</label>
            <input
              type="text"
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
              value={(amendForm.replacement.total ?? 0).toFixed(2)}
              disabled
            />
          </div>
          <div>
            <label className="text-xs opacity-70">Trukme (hours)</label>
            <input
              type="text"
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
              value={amendForm.replacement.trukme ?? 0}
              disabled
            />
          </div>
          <div>
            <label className="text-xs opacity-70">Unit</label>
            <input
              type="text"
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
              value={amendForm.replacement.unit}
              disabled
            />
          </div>
          <div>
            <label className="text-xs opacity-70">Type of Works</label>
            <input
              type="text"
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
              value={amendForm.replacement.type_of_works}
              disabled
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs opacity-70">Description</label>
            <textarea
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
              rows={2}
              value={amendForm.replacement.description}
              disabled
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs opacity-70">Lietuviškas Aprašymas</label>
            <textarea
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
              rows={2}
              value={amendForm.replacement.liet_aprasymas}
              disabled
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs opacity-70">Notes (optional)</label>
            <textarea
              value={amendForm.note}
              onChange={(e) => setAmendForm((f) => ({ ...f, note: e.target.value }))}
              className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
              rows={2}
            />
          </div>
        </div>
      )}

      {amendForm.mode === 'remove' && (
        <div>
          <label className="text-xs opacity-70">Notes (optional)</label>
          <textarea
            value={amendForm.note}
            onChange={(e) => setAmendForm((f) => ({ ...f, note: e.target.value }))}
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
            rows={3}
          />
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => setShowAmendModal(false)} className="hover:bg-white/5">
          Cancel
        </Button>
        <Button onClick={confirmAmend}>Confirm</Button>
      </div>
    </div>
  )}
</EnhancedModal>

{/* Assign SORs to Teams */}
<EnhancedModal
  isOpen={showAssignTeamsModal}
  onClose={() => {
    setShowAssignTeamsModal(false);
    setTeamCategoryView(null);
  }}
  title={teamCategoryView ? "Assign SORs to teams" : "Select Team Category"}
  palette={palette}
  maxWidth="max-w-3xl"
>
  {!teamCategoryView ? (
    // Category Selection View
    <div className="space-y-4">
      <p className="text-sm opacity-70 mb-4">
        Select a team category to view and assign SOR codes:
      </p>

      <button
        onClick={() => setTeamCategoryView('rsc')}
        className={`w-full p-6 text-left rounded-lg border transition-colors ${palette.border} ${palette.card} hover:bg-white/10`}
      >
        <div className="flex items-center justify-between">
<div>
  <h3 className="text-lg font-semibold">RSC Teams</h3>
</div>
          <div className={`px-3 py-1 rounded-full text-sm border ${palette.border} bg-white/5`}>
            {getCategoryTeamCount('rsc')} teams
          </div>
        </div>
      </button>

      <button
        onClick={() => setTeamCategoryView('subcontractor')}
        className={`w-full p-6 text-left rounded-lg border transition-colors ${palette.border} ${palette.card} hover:bg-white/10`}
      >
        <div className="flex items-center justify-between">
<div>
  <h3 className="text-lg font-semibold">Subcontractor Teams</h3>
</div>
          <div className={`px-3 py-1 rounded-full text-sm border ${palette.border} bg-white/5`}>
            {getCategoryTeamCount('subcontractor')} teams
          </div>
        </div>
      </button>

      <button
        onClick={() => setTeamCategoryView('electric')}
        className={`w-full p-6 text-left rounded-lg border transition-colors ${palette.border} ${palette.card} hover:bg-white/10`}
      >
        <div className="flex items-center justify-between">
<div>
  <h3 className="text-lg font-semibold">Electric Teams</h3>
</div>
          <div className={`px-3 py-1 rounded-full text-sm border ${palette.border} bg-white/5`}>
            {getCategoryTeamCount('electric')} teams
          </div>
        </div>
      </button>

      <div className="flex justify-end gap-2 mt-6">
        <Button 
          variant="ghost" 
          onClick={() => {
            setShowAssignTeamsModal(false);
            setTeamCategoryView(null);
          }} 
          className="hover:bg-white/5"
        >
          Cancel
        </Button>
      </div>
    </div>
  ) : (
    // Team Selection View (existing functionality)
    <>
      <div className="flex items-center justify-between mb-4">
        <Button
          variant="ghost"
          onClick={() => setTeamCategoryView(null)}
          className="hover:bg-white/5"
          leftIcon={<ArrowLeft size={16} />}
        >
          Back to Categories
        </Button>
      </div>

      <p className="text-sm opacity-70 mb-4">
        Click a team to expand/collapse, then select which SOR codes the team will handle.
      </p>

      <div className={`border ${palette.border} rounded-lg p-4 bg-black/40 max-h-80 overflow-y-auto`}>
        {getFilteredTeamsByCategory(teamCategoryView).map((team) => {
          const assigned = teamSorAssignments[team.id] || [];
          const collapsed = collapsedTeams[team.id] !== false;

          const sortedCodes = [...jobSorCodes].sort((a, b) =>
            (a.code_number ?? 0) - (b.code_number ?? 0) || a.sor_code.localeCompare(b.sor_code)
          );

          const allSelected = sortedCodes.length > 0 && assigned.length === sortedCodes.length;

          return (
            <div key={team.id} className={`my-3 p-3 border ${palette.border} rounded-lg bg-black/30`}>
              <button
                type="button"
                onClick={() => setCollapsedTeams((c) => ({ ...c, [team.id]: c[team.id] === false ? true : false }))}
                className="w-full flex items-center justify-between font-semibold hover:text-white/80 transition-colors"
              >
                <span>{team.team_name}</span>
                <span>{collapsed ? '[+]' : '[-]'}</span>
              </button>

              {!collapsed && (
                <div className="pl-2 mt-3">
                  {sortedCodes.length === 0 ? (
                    <p className={`text-sm ${palette.subtle}`}>No SOR codes found for this job.</p>
                  ) : (
                    <>
                      <div className="flex items-center space-x-2 py-2">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={() => {
                            const allIds = sortedCodes.map((c) => c.id);
                            setTeamSorAssignments((prev) => ({
                              ...prev,
                              [team.id]: allSelected ? [] : allIds,
                            }));
                          }}
                          className="h-4 w-4 accent-current"
                        />
                        <label className="text-sm">Select All</label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-1">
                        {sortedCodes.map((code) => {
                          const isChecked = assigned.includes(code.id);
                          return (
                            <label key={code.id} className="flex items-center space-x-2 py-1 truncate cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  setTeamSorAssignments((prev) => {
                                    const cur = new Set(prev[team.id] || []);
                                    if (cur.has(code.id)) cur.delete(code.id);
                                    else cur.add(code.id);
                                    return { ...prev, [team.id]: Array.from(cur) };
                                  });
                                }}
                                className="h-4 w-4 accent-current"
                              />
                              <span className="text-sm truncate">
                                {(code.code_number ?? 0)} — {code.sor_code} — {code.location}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex justify-end gap-2 mt-4">
        <Button variant="ghost" onClick={() => {
          setShowAssignTeamsModal(false);
          setTeamCategoryView(null);
        }} className="hover:bg-white/5">
          Cancel
        </Button>
        <Button onClick={saveTeamAssignments}>Confirm Changes</Button>
      </div>
    </>
  )}
</EnhancedModal>

{/* Approve extra work -> choose team(s) */}
<EnhancedModal
  isOpen={showAssignModal}
  onClose={() => setShowAssignModal(false)}
  title="Approve extra & assign teams"
  palette={palette}
  maxWidth="max-w-2xl"
>
  <div className="space-y-4">
    <div className="text-sm opacity-80">
      Choose team(s) to assign the new SOR to (optional). You can skip this and assign later.
    </div>
    <div className="grid grid-cols-2 gap-2">
      {teamsList
        .filter(t => assignedTeams.includes(t.team_name))
        .map((t) => (
          <label key={t.id} className="inline-flex items-center gap-2 p-2 rounded hover:bg-white/5 cursor-pointer">
            <input
              type="checkbox"
              checked={chosenTeams.has(t.team_name)}
              onChange={() => toggleChosenTeam(t.team_name)}
            />
            <span>{t.team_name}</span>
          </label>
        ))}
    </div>
    <div className="flex justify-end gap-2">
      <Button variant="ghost" onClick={() => setShowAssignModal(false)} className="hover:bg-white/5">
        Cancel
      </Button>
      <Button onClick={confirmApproveExtraToTeams}>Approve & Assign</Button>
    </div>
  </div>
</EnhancedModal>

      {/* Remove Approved Extra Work */}
      <ConfirmModal
        isOpen={showRemoveApprovedModal}
        onCancel={() => {
          setShowRemoveApprovedModal(false);
          setItemToRemove(null);
        }}
        onConfirm={() => itemToRemove && handleRemoveApprovedExtraWork(itemToRemove)}
        confirmText="Remove"
        title="Remove approved extra work?"
        message="This will delete the approved extra work record."
        palette={palette}
      />

      {/* Edit Extra Work Modal */}
{showExtraWorkModal && editingExtraWork && (
  <EnhancedModal
    isOpen={showExtraWorkModal}
    onClose={() => {
      setShowExtraWorkModal(false);
      setEditingExtraWork(null);
    }}
    title="Edit Extra Work Submission"
    palette={palette}
    maxWidth="max-w-4xl"
  >
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        {/* SOR Code */}
<div className="relative">
  <label className="text-xs opacity-70">SOR Code *</label>
  <input
    value={editingExtraWork.sor_code}
    onChange={(e) => handleEditExtraWorkSorCodeChange(e.target.value)}
    onFocus={() => {
      if (editingExtraWork.sor_code && extraSorSuggestions.length > 0) {
        setShowExtraSuggestions(true);
      }
    }}
    onBlur={() => {
      setTimeout(() => setShowExtraSuggestions(false), 200);
    }}
    className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
    placeholder="e.g. 460012"
    autoComplete="off"
  />
  {showExtraSuggestions && extraSorSuggestions.length > 0 && (
    <div className={`absolute z-50 w-full mt-1 rounded-lg border ${palette.border} bg-black shadow-lg max-h-60 overflow-auto`}>
      {extraSorSuggestions.map((suggestion, idx) => (
        <button
          key={idx}
          type="button"
          onClick={() => selectExtraSorSuggestion(suggestion.sor_code)}
          className={`w-full text-left px-4 py-3 hover:bg-white/10 transition-colors border-b ${palette.border} last:border-b-0`}
        >
          <div className="font-medium text-white">{suggestion.sor_code}</div>
          <div className={`text-xs ${palette.subtle} truncate`}>{suggestion.full_description}</div>
        </button>
      ))}
    </div>
  )}
</div>

        {/* Quantity */}
        <div>
          <label className="text-xs opacity-70">Quantity *</label>
          <input
            type="number"
            step="any"
            value={editingExtraWork.quantity || ''}
            onChange={(e) => {
              const raw = e.target.value;
              const qty = raw === '' ? 0 : parseFloat(raw);
              const rate = Number(editingExtraWork.rate || 0);
              const dr =
                rate > 0
                  ? (Number(editingExtraWork.discount || 0) / rate) * 100
                  : 6.5;
              const discount = (rate * dr) / 100;
              setEditingExtraWork((prev) =>
                prev && {
                  ...prev,
                  quantity: qty,
                  discount,
                  total: qty * (rate + discount),
                }
              );
            }}
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
            min={0}
          />
        </div>

        {/* Discount Rate (%) */}
        <div>
          <label className="text-xs opacity-70">Discount Rate (%)</label>
          <input
            type="number"
            step="0.1"
            value={
              (() => {
                const r = Number(editingExtraWork.rate || 0);
                const d = Number(editingExtraWork.discount || 0);
                return r > 0 ? ((d / r) * 100).toFixed(2) : '6.50';
              })()
            }
            onChange={(e) => {
              const dr = Number(e.target.value) || 0;
              const rate = Number(editingExtraWork.rate || 0);
              const qty = Number(editingExtraWork.quantity || 0);
              const discount = (rate * dr) / 100;
              setEditingExtraWork((prev) =>
                prev && {
                  ...prev,
                  discount,
                  total: qty * (rate + discount),
                }
              );
            }}
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
            min={0}
          />
        </div>

        {/* Location */}
        <div>
          <label className="text-xs opacity-70">Location</label>
          <input
            value={editingExtraWork.location || ''}
            onChange={(e) =>
              setEditingExtraWork((prev) =>
                prev ? { ...prev, location: e.target.value } : null
              )
            }
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
            placeholder="KITCHEN, BATHROOM, etc."
          />
        </div>

        {/* Notes */}
        <div className="md:col-span-2">
          <label className="text-xs opacity-70">Notes</label>
          <textarea
            value={editingExtraWork.note || ''}
            onChange={(e) =>
              setEditingExtraWork((prev) =>
                prev ? { ...prev, note: e.target.value } : null
              )
            }
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent`}
            rows={2}
            placeholder="Describe what is being replaced/changed"
          />
        </div>

        {/* Rate (£) */}
        <div>
          <label className="text-xs opacity-70">Rate (£)</label>
          <input
            type="text"
            value={(Number(editingExtraWork.rate || 0)).toFixed(2)}
            disabled
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
          />
        </div>

        {/* Discount (£) */}
        <div>
          <label className="text-xs opacity-70">Discount (£)</label>
          <input
            type="text"
            value={(Number(editingExtraWork.discount || 0)).toFixed(2)}
            disabled
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
          />
        </div>

        {/* Total (£) */}
        <div>
          <label className="text-xs opacity-70">Total (£)</label>
          <input
            type="text"
            value={`£${Number(editingExtraWork.total || 0).toFixed(2)}`}
            disabled
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
          />
        </div>

        {/* Trukmė (h) */}
        <div>
          <label className="text-xs opacity-70">Trukmė (h)</label>
          <input
            type="text"
            value={Number(editingExtraWork.trukme || 0)}
            disabled
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
          />
        </div>

        {/* Description */}
        <div className="md:col-span-2">
          <label className="text-xs opacity-70">Description</label>
          <textarea
            value={editingExtraWork.description || ''}
            disabled
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
            rows={2}
          />
        </div>

        {/* Type of Works */}
        <div>
          <label className="text-xs opacity-70">Type of Works</label>
          <input
            type="text"
            value={editingExtraWork.type_of_works || ''}
            disabled
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
          />
        </div>

        {/* Unit */}
        <div>
          <label className="text-xs opacity-70">Unit</label>
          <input
            type="text"
            value={editingExtraWork.unit || ''}
            disabled
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
          />
        </div>

        {/* Lietuviškas aprašymas */}
        <div className="md:col-span-2">
          <label className="text-xs opacity-70">Liet. Aprašymas</label>
          <textarea
            value={editingExtraWork.liet_aprasymas || ''}
            disabled
            className={`w-full px-3 py-2 rounded border ${palette.border} bg-transparent opacity-60`}
            rows={2}
          />
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          onClick={() => {
            setShowExtraWorkModal(false);
            setEditingExtraWork(null);
          }}
          className="hover:bg-white/5"
        >
          Cancel
        </Button>
        <Button onClick={() => editingExtraWork && handleConfirmEditExtraWork(editingExtraWork)}>
          Save
        </Button>
      </div>
    </div>
  </EnhancedModal>
)}

      {/* Spec Upload Modal */}
      <EnhancedModal
        isOpen={showSpecUpload}
        onClose={() => setShowSpecUpload(false)}
        title="Upload Specification"
        palette={palette}
      >
        <div className="space-y-4">
          <p className="text-sm opacity-70">
            Select an Excel file (.xlsx) with columns: <strong>SOR Code, Location, Notes, QT</strong>.
          </p>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = (ev) => {
                const data = new Uint8Array(ev.target!.result as ArrayBuffer);
                const wb = XLSX.read(data, { type: 'array' });
                const ws = wb.Sheets[wb.SheetNames[0]];
                const rows = XLSX.utils.sheet_to_json<string[][]>(ws, { header: 1 });
                if (rows.length < 2) {
                  toast.error('Excel file seems empty');
                  return;
                }
                const hdrs = rows[0].map((h) => String(h).trim().toLowerCase());
                const req = ['sor code', 'location', 'notes', 'qt'];
                for (let i = 0; i < req.length; i++) {
                  if (hdrs[i] !== req[i]) {
                    toast.error(`Invalid header at column ${i + 1}`);
                    return;
                  }
                }
                const toInsert: any[] = [];
                const skipped: string[] = [];
                const existingMax = specs.reduce((max, s) => Math.max(max, s.code_number ?? 0), 0);
                let nextCodeNumber = existingMax + 1;
                for (let i = 1; i < rows.length; i++) {
                  const r = rows[i];
                  if (r.length < 4) continue;
                  const code = normalizeSorCode(String(r[0] || ''));
                  const match = findScheduleRow(code, scheduleData);
                  if (!match) {
                    skipped.push(code);
                    continue;
                  }
                  const qty = Number(r[3]) || 0;
                  const rate = match.price || 0;
                  const disc = (rate * 6.5) / 100;
                  const tot = qty * (rate + disc);
                  toInsert.push({
                    code_number: nextCodeNumber++,
                    job_id: job.id,
                    sor_code: code,
                    location: String(r[1] || ''),
                    notes: String(r[2] || ''),
                    manager_note: '',
                    description: match.full_description,
                    quantity: qty,
                    liet_aprasymas: match.lithuanian_description,
                    trukme: Math.round(Number(match.time) || 0),
                    type_of_works: match.type_of_works,
                    unit: match.unit,
                    rate,
                    discount: disc,
                    total: tot,
                  });
                }
                if (!toInsert.length) {
                  toast.error('No valid SOR codes found');
                  return;
                }
                supabase
                  .from('specification')
                  .insert(toInsert)
                  .then(({ error }) => {
                    if (error) toast.error('Upload failed');
                    else {
                      toast.success('Specification uploaded!');
                      supabase
                        .from('specification')
                        .select('*')
                        .eq('job_id', job.id)
                        .then(({ data }) => setSpecs(data || []));
                    }
                  });
                if (skipped.length) {
                  toast.error(`These codes were skipped: ${skipped.join(', ')}`);
                }
                setShowSpecUpload(false);
              };
              reader.readAsArrayBuffer(f);
            }}
            className="w-full"
          />
          <div className="flex justify-end">
            <Button variant="ghost" onClick={() => setShowSpecUpload(false)} className="hover:bg-white/5">
              Close
            </Button>
          </div>
        </div>
      </EnhancedModal>
    </section>
  );
}

const ChevronUpIcon = () => <ChevronLeft className="-rotate-90" size={16} />;
const ChevronDownIcon = () => <ChevronRight className="-rotate-90" size={16} />;

export default JobDetails;