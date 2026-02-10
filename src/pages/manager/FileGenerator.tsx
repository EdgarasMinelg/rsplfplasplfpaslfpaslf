/* eslint-disable @typescript-eslint/no-explicit-any */
/* ────────────────────────────────────────────────────────────────────────────────────────────────
   File: src/pages/manager/FileGenerator.tsx
   Visual refresh to match UsersList/ManagerHome:
     • Theme sync (getRootTheme/useThemeSync)
     • Palette-based styling
     • Section intro animation
     • Header card + rounded-3xl bordered sections
     • Solid black modals (EnhancedModal-style)
   NOTE: All generation logic, storage paths, and behaviours are unchanged.
   ──────────────────────────────────────────────────────────────────────────────────────────────── */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileSpreadsheet,
  Search,
  X,
  Shield,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { saveAs } from 'file-saver';
import JSZip from 'jszip';

/* ────────────────────────────────────────────────
   Interfaces
   ──────────────────────────────────────────────── */
interface Job {
  id: string;
  job_number: string;
  address: string;
  type: string;
  start_date: string; // used for folder derivation
}

interface JobSorCode {
  id: string;
  code_number: number;
  sor_code: string;
  location: string;
}

/* -----------------------------
   Theme & Utilities (match UsersList)
----------------------------- */
const STYLE_ID = 'file-generator-animations';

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

    const media =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const onMedia = () => sync();
    media?.addEventListener('change', onMedia);

    const onStorage = (event: StorageEvent) => {
      if (event.key === 'hero-theme' || event.key === 'bento-theme') sync();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onStorage);
    }

    return () => {
      observer.disconnect();
      media?.removeEventListener('change', onMedia);
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
      }
    };
  }, []);
  return [theme] as const;
};

/* -----------------------------
   Palette (match UsersList)
----------------------------- */
const usePalette = (theme: string) =>
  useMemo(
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

/* -----------------------------
   Solid Black Modal Shells (Enhanced/Confirm)
----------------------------- */
function EnhancedModal({
  isOpen,
  onClose,
  title,
  children,
  palette,
  maxWidth = 'max-w-md',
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
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4">
      <div className={`rounded-3xl w-full ${maxWidth} border ${palette.border} bg-black text-white`}>
        <div className={`flex items-center justify-between p-6 border-b ${palette.border}`}>
          <h2 className="text-xl font-bold">{title}</h2>
          <button
            onClick={onClose}
            className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-6">{children}</div>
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
          <button
            onClick={onCancel}
            className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-6 space-y-6">
          <p className="text-sm">{message}</p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={onCancel} className="hover:bg-white/5">
              {cancelText}
            </Button>
            <Button
              variant="primary"
              onClick={onConfirm}
              className="bg-red-600 hover:bg-red-500 text-white"
            >
              {confirmText}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -----------------------------
   Form Input (transparent like UsersList)
----------------------------- */
function TextInput({
  label,
  value,
  onChange,
  placeholder,
  palette,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  palette: any;
  type?: string;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`}
      />
    </div>
  );
}

/* ────────────────────────────────────────────────
   Helpers – generic
   ──────────────────────────────────────────────── */
const getImageDimensions = (url: string): Promise<{ width: number; height: number }> =>
  new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res({ width: img.width, height: img.height });
    img.onerror = rej;
    img.src = url;
  });

// <- NEW: treat "O" (in any case/with whitespace) as omitted
const isOmitted = (spec: any) =>
  String(spec?.code_omitted ?? '')
    .trim()
    .toUpperCase() === 'O';

// Helper to get formatted type prefix for file naming
const getTypePrefix = (type: string): string => {
  const typeMap: Record<string, string> = {
    'VOID': 'VOID',
    'ELECTRIC': 'ELECTRIC',
    'OTHER_WORKS': 'OW',
    'AM': 'AM'
  };
  return typeMap[type] || type.replace(/[^A-Z0-9]/g, '');
};

const FILE_SIZE_THRESHOLD = 18 * 1024 * 1024; // 18 MB

/* ────────────────────────────────────────────────
   Generation-Progress Modal (restyled in-page)
   ──────────────────────────────────────────────── */
const ProgressOverlay: React.FC<{
  isOpen: boolean;
  type: string;
  current: number;
  total: number;
  status: 'processing' | 'uploading' | 'done';
  palette: any;
}> = ({ isOpen, type, current, total, status, palette }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[10001] flex items-center justify-center bg-black/80 p-4">
      <div className={`w-full max-w-md rounded-3xl border ${palette.border} bg-black p-6 text-center`}>
        <h2 className="mb-2 text-xl font-bold text-white">{type}</h2>
        <p className={`mb-1 text-sm ${palette.subtle}`}>
          {status === 'processing' ? 'Processing file(s)…' : status === 'uploading' ? 'Uploading to Supabase…' : 'Done!'}
        </p>
        <p className={`mb-4 text-sm ${palette.subtle}`}>Progress {current} / {total}</p>
        {status !== 'done' ? <LoadingSpinner size="lg" /> : <div className="text-3xl text-green-500">✔️</div>}
      </div>
    </div>
  );
};

/* ────────────────────────────────────────────────
   Add-Note Modal (kept for parity if needed later)
   ──────────────────────────────────────────────── */
const AddNoteModal: React.FC<{
  currentNote: string;
  onConfirm: (note: string) => void;
  onCancel: () => void;
  palette: any;
}> = ({ currentNote, onConfirm, onCancel, palette }) => {
  const [noteText, setNoteText] = useState(currentNote);
  return (
    <EnhancedModal isOpen title="Add Operative Note" onClose={onCancel} palette={palette}>
      <textarea
        className={`w-full rounded-lg border ${palette.border} bg-transparent p-3 text-white placeholder-white/60`}
        rows={4}
        value={noteText}
        onChange={(e) => setNoteText(e.target.value)}
        placeholder="Enter your note…"
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} className="hover:bg-white/5">
          Cancel
        </Button>
        <Button onClick={() => onConfirm(noteText)}>Confirm</Button>
      </div>
    </EnhancedModal>
  );
};

/* ────────────────────────────────────────────────
   Contractor Settings Modal
   ──────────────────────────────────────────────── */
const ContractorModal: React.FC<{
  name: string;
  sign: '+' | '-';
  percentStr: string;
  onChangeName: (v: string) => void;
  onChangeSign: (v: '+' | '-') => void;
  onChangePercentStr: (v: string) => void;
  onCancel: () => void;
  onGenerate: () => void;
  palette: any;
}> = ({ name, sign, percentStr, onChangeName, onChangeSign, onChangePercentStr, onCancel, onGenerate, palette }) => {
  return (
    <EnhancedModal isOpen title="Contractor Details" onClose={onCancel} palette={palette}>
      <div className="space-y-4">
        <TextInput label="Contractor name" value={name} onChange={onChangeName} placeholder="Enter contractor name…" palette={palette} />
        <div>
          <label className="block text-sm font-medium mb-2">Contractor Percentage</label>
          <div className="flex items-center gap-2">
            <select
              className={`rounded-lg border ${palette.border} bg-transparent p-2`}
              value={sign}
              onChange={(e) => onChangeSign(e.target.value as '+' | '-')}
            >
              <option className="text-black" value="+">+</option>
              <option className="text-black" value="-">-</option>
            </select>
            <input
              type="number"
              step="0.01"
              className={`flex-1 rounded-lg border ${palette.border} bg-transparent p-2`}
              placeholder="e.g. 24.6"
              value={percentStr}
              onChange={(e) => onChangePercentStr(e.target.value)}
            />
            <span>%</span>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} className="hover:bg-white/5">Cancel</Button>
          <Button onClick={onGenerate}>Generate</Button>
        </div>
      </div>
    </EnhancedModal>
  );
};

/* ────────────────────────────────────────────────
   Remove-Code Modal (kept stylistically)
   ──────────────────────────────────────────────── */
const RemoveCodeModalCustom: React.FC<{
  onConfirm: (reason: string, file: File) => void;
  onCancel: () => void;
  palette: any;
}> = ({ onConfirm, onCancel, palette }) => {
  const [reason, setReason] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  return (
    <EnhancedModal isOpen title="Remove SOR Code" onClose={onCancel} palette={palette}>
      <p className="text-sm mb-3">Please provide a reason for removing this SOR code. This action cannot be undone.</p>
      <textarea
        className={`w-full rounded-lg border ${palette.border} bg-transparent p-3 text-white placeholder-white/60`}
        rows={3}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Enter reason…"
      />
      <input
        type="file"
        accept="image/*"
        onChange={(e) => e.target.files && setSelectedFile(e.target.files[0])}
        className="mt-3"
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} className="hover:bg-white/5">Cancel</Button>
        <Button
          onClick={() => {
            if (!reason.trim() || !selectedFile) {
              alert('Please provide both a reason and an image.');
              return;
            }
            onConfirm(reason, selectedFile);
          }}
        >
          Confirm
        </Button>
      </div>
    </EnhancedModal>
  );
};

/* ────────────────────────────────────────────────
   Image-Preview Modal
   ──────────────────────────────────────────────── */
const ImagePreviewModal: React.FC<{
  images: string[];
  currentIndex: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  palette: any;
}> = ({ images, currentIndex, onClose, onPrev, onNext, palette }) => (
  <div className="fixed inset-0 z-[10002] flex items-center justify-center bg-black/80 p-4">
    <div className={`relative rounded-3xl border ${palette.border} bg-black p-2`}>
      <img
        src={images[currentIndex]}
        alt={`Preview ${currentIndex + 1}`}
        className="max-h-[80vh] max-w-[85vw] rounded-xl"
      />
      <button onClick={onClose} className="absolute right-3 top-3 text-white">
        <X size={20} />
      </button>
      {currentIndex > 0 && (
        <button onClick={onPrev} className="absolute left-3 top-1/2 -translate-y-1/2 text-3xl text-white">‹</button>
      )}
      {currentIndex < images.length - 1 && (
        <button onClick={onNext} className="absolute right-3 top-1/2 -translate-y-1/2 text-3xl text-white">›</button>
      )}
    </div>
  </div>
);

/* ────────────────────────────────────────────────
   Upload-Document Modal
   ──────────────────────────────────────────────── */
const UploadModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onUpload: (file: File, customName: string) => void;
  selectedFile: File | null;
  palette: any;
}> = ({ isOpen, onClose, onUpload, selectedFile, palette }) => {
  const [customName, setCustomName] = useState('');
  if (!isOpen) return null;
  return (
    <EnhancedModal isOpen title="Upload Document" onClose={onClose} palette={palette}>
      {selectedFile && (
        <p className={`mb-2 text-sm ${palette.subtle}`}>Selected File: {selectedFile.name}</p>
      )}
      <TextInput
        label="Custom File Name"
        value={customName}
        onChange={setCustomName}
        placeholder="Enter custom name for file"
        palette={palette}
      />
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} className="hover:bg-white/5">
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (selectedFile && customName.trim()) {
              onUpload(selectedFile, customName);
              onClose();
            } else {
              alert('Please enter a custom name for the file.');
            }
          }}
        >
          Upload
        </Button>
      </div>
    </EnhancedModal>
  );
};

/* ────────────────────────────────────────────────
   During-Upload Preview Modal
   ──────────────────────────────────────────────── */
const DuringUploadModal: React.FC<{
  isOpen: boolean;
  files: File[];
  onConfirm: (files: File[]) => void;
  onCancel: () => void;
  onRemove: (index: number) => void;
  palette: any;
}> = ({ isOpen, files, onConfirm, onCancel, onRemove, palette }) => {
  if (!isOpen) return null;
  return (
    <EnhancedModal isOpen title="Preview DURING Images" onClose={onCancel} palette={palette} maxWidth="max-w-2xl">
      <div className="grid max-h-[60vh] grid-cols-4 gap-2 overflow-y-auto pr-2">
        {files.map((file, index) => {
          const previewUrl = URL.createObjectURL(file);
          return (
            <div key={index} className="relative h-24 w-24">
              <img src={previewUrl} alt={`Preview ${index + 1}`} className="h-full w-full rounded object-cover" />
              <button
                onClick={() => {
                  onRemove(index);
                  URL.revokeObjectURL(previewUrl);
                }}
                className="absolute right-0 top-0 flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-white"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} className="hover:bg-white/5">
          Cancel
        </Button>
        <Button onClick={() => onConfirm(files)} disabled={files.length === 0}>
          Confirm Upload
        </Button>
      </div>
    </EnhancedModal>
  );
};

/* ────────────────────────────────────────────────
   Upload-Result Modal
   ──────────────────────────────────────────────── */
interface FailedUpload {
  file: File;
  error: string;
}
const UploadResultModal: React.FC<{
  successCount: number;
  failed: FailedUpload[];
  onClose: () => void;
  onRetry: (failedFiles: File[]) => void;
  palette: any;
}> = ({ successCount, failed, onClose, onRetry, palette }) => (
  <EnhancedModal isOpen title="Upload Result" onClose={onClose} palette={palette}>
    {failed.length === 0 ? (
      <>
        <h3 className="mb-2 text-lg text-green-500">Upload Complete</h3>
        <p className={`${palette.subtle}`}>All images uploaded successfully.</p>
      </>
    ) : (
      <>
        <h3 className="mb-2 text-lg text-yellow-500">Upload Completed with Errors</h3>
        <p className={`${palette.subtle}`}>
          {successCount} succeeded, {failed.length} failed.
        </p>
        <h4 className="mb-2 mt-4 text-base text-red-500">Failed Images:</h4>
        <div className="grid max-h-[40vh] grid-cols-4 gap-2 overflow-y-auto">
          {failed.map((f, idx) => {
            const url = URL.createObjectURL(f.file);
            return (
              <div key={idx} className="relative h-24 w-24">
                <img src={url} className="h-full w-full rounded object-cover" />
                <div className="absolute bottom-0 left-0 bg-red-500 p-1 text-xs text-white">
                  {f.error}
                </div>
              </div>
            );
          })}
        </div>
      </>
    )}
    <div className="mt-4 flex justify-end gap-2">
      {failed.length > 0 && (
        <Button onClick={() => onRetry(failed.map((f) => f.file))} variant="secondary">
          Retry Failed
        </Button>
      )}
      <Button onClick={onClose}>Close</Button>
    </div>
  </EnhancedModal>
);

/* ======================================================================== */
/*                                MAIN COMPONENT                            */
/* ======================================================================== */
export function FileGenerator() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate = useNavigate();

  // Theme & palette
  const [theme] = useThemeSync();
  const palette = usePalette(theme);

  // Intro animation mount
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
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
    return () => { style.remove(); };
  }, []);

  useEffect(() => {
    if (!sectionRef.current || typeof window === 'undefined') {
      setVisible(true);
      return;
    }
    const node = sectionRef.current;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      });
    }, { threshold: 0.2 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  /* ───────── State ───────── */
  const [jobDetails, setJobDetails] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedFiles, setGeneratedFiles] = useState<{ name: string; url: string }[]>([]);

  const [showProgressModal, setShowProgressModal] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // Codes modal
  const [showCodeFileModal, setShowCodeFileModal] = useState(false);
  const [jobSorCodes, setJobSorCodes] = useState<JobSorCode[]>([]);
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);

  // contractor modal state
  const [showContractorModal, setShowContractorModal] = useState(false);
  const [contractorName, setContractorName] = useState('');
  const [contractorSign, setContractorSign] = useState<'+' | '-' >('+');
  const [contractorPctStr, setContractorPctStr] = useState(''); // e.g. "24.6"

  const [progressState, setProgressState] = useState<{
    type: string;
    current: number;
    total: number;
    status: 'processing' | 'uploading' | 'done';
  }>({ type: '', current: 0, total: 0, status: 'processing' });

  /* ───────── A tiny helper that ALWAYS recomputes Y/M from start_date ───────── */
  const getYearMonthFromStartDate = () => {
    const d = jobDetails?.start_date ? new Date(jobDetails.start_date) : new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return { year, month };
  };

  /* ───────── Effects ───────── */
  useEffect(() => {
    if (!jobId) {
      setError('No job ID provided');
      setLoading(false);
      return;
    }
    fetchJobDetails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  useEffect(() => {
    if (jobDetails) fetchGeneratedFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobDetails]);

  // Fetch codes for “Generate Code File” modal
  useEffect(() => {
    if (!jobDetails) return;
    supabase
      .from('specification')
      .select('id, code_number, sor_code, location')
      .eq('job_id', jobId)
      .then(({ data }) => setJobSorCodes(data || []));
  }, [jobDetails, jobId]);

  /* ───────── Supabase fetchers / helpers ───────── */
  const fetchJobDetails = async () => {
    try {
      const { data, error: se } = await supabase
        .from('jobs')
        .select('id, job_number, address, type, start_date')
        .eq('id', jobId)
        .single();
      if (se) throw se;
      if (!data) throw new Error('Job not found');
      setJobDetails(data);
    } catch (err: any) {
      console.error('Error fetching job details:', err);
      setError(err.message || 'Failed to load job details');
    } finally {
      setLoading(false);
    }
  };

  const fetchImageAsBase64 = async (url: string): Promise<string> => {
    const res = await fetch(url);
    if (!res.ok) throw new Error('Image fetch failed');
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const getAllImageUrlsFromFolder = async (folderPath: string): Promise<string[]> => {
    const urls: string[] = [];
    const { data } = await supabase.storage.from('job-images').list(folderPath);
    if (!data || data.length === 0) return urls;
    for (const file of data.filter((f) => /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name))) {
      const { data: pub } = supabase.storage.from('job-images').getPublicUrl(`${folderPath}${file.name}`);
      if (pub?.publicUrl) urls.push(pub.publicUrl);
    }
    return urls;
  };

  const getUniqueFilename = async (prefix: string): Promise<string> => {
    if (!jobDetails || !jobId) return `${prefix}.xlsx`;
    const { year, month } = getYearMonthFromStartDate();
    const base = `${year}/${month}/${jobDetails.type}/${jobId}/FileGenerator/`;
    const { data } = await supabase.storage.from('job-images').list(base);
    let idx = 1;
    let name = `${prefix}.xlsx`;
    while (data?.some((f) => f.name === name)) {
      idx += 1;
      name = `${prefix}${idx}.xlsx`;
    }
    return name;
  };

  const getUniquePdfFilename = async (prefix: string): Promise<string> => {
    if (!jobDetails || !jobId) return `${prefix}.pdf`;
    const { year, month } = getYearMonthFromStartDate();
    const base = `${year}/${month}/${jobDetails.type}/${jobDetails.id}/FileGenerator/`;
    const { data } = await supabase.storage.from('job-images').list(base);
    let idx = 1;
    let name = `${prefix}.pdf`;
    while (data?.some((f) => f.name === name)) {
      idx += 1;
      name = `${prefix}${idx}.pdf`;
    }
    return name;
  };

  const uploadExcelFile = async (
    prefix: string,
    buffer: ArrayBuffer,
    override?: string,
  ): Promise<string | null> => {
    if (!jobDetails || !jobId) return null;
    const { year, month } = getYearMonthFromStartDate();
    const base = `${year}/${month}/${jobDetails.type}/${jobId}/FileGenerator/`;
    const name = override || (await getUniqueFilename(prefix));
    const fullPath = `${base}${name}`;
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const { error } = await supabase.storage.from('job-images').upload(fullPath, blob, { upsert: true });
    if (error) {
      toast.error(`Failed to upload ${name}`);
      console.error(error);
      return null;
    }
    const { data } = supabase.storage.from('job-images').getPublicUrl(fullPath);
    return data.publicUrl;
  };

  const finalizeAndUploadWorkbook = async (
    wb: ExcelJS.Workbook,
    prefix: string,
  ): Promise<{ name: string; url: string } | null> => {
    const buf = await wb.xlsx.writeBuffer();
    const name = await getUniqueFilename(prefix);
    const url = await uploadExcelFile(prefix, buf, name);
    if (!url) return null;
    return { name, url };
  };

  const fetchGeneratedFiles = async () => {
    if (!jobDetails || !jobId) return;
    const { year, month } = getYearMonthFromStartDate();
    const base = `${year}/${month}/${jobDetails.type}/${jobId}/FileGenerator/`;
    const { data } = await supabase.storage.from('job-images').list(base);
    if (!data) return;
    const files: { name: string; url: string }[] = [];
    for (const f of data.filter((d) => /\.(xlsx|pdf)$/i.test(d.name))) {
      const { data: pub } = supabase.storage.from('job-images').getPublicUrl(`${base}${f.name}`);
      if (pub?.publicUrl) files.push({ name: f.name, url: pub.publicUrl });
    }
    setGeneratedFiles(files);
  };

  /* ─────────────────────────────────────────────
      1. Full-Specification Generator
     ───────────────────────────────────────────── */
  const handleGenerateFullSpec = async () => {
    setIsGenerating(true);
    setShowProgressModal(true);
    await new Promise((r) => setTimeout(r, 50));
    setProgressState({ type: 'Full Specification', current: 0, total: 1, status: 'processing' });

    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Full Specification');

      ws.addRow(['', 'Job Number:', jobDetails?.job_number ?? '']);
      ws.addRow(['', 'Type:', jobDetails?.type ?? '']);
      ws.addRow(['', 'Address:', jobDetails?.address ?? '']);
      ws.addRow([]);

      const head = ws.addRow(['SOR Code', 'Location', 'Notes', 'Description', 'QT', 'Type of Works', 'Unit']);
      head.eachCell((c) => {
        c.font = { bold: true };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      });

      const { data: specs, error: se } = await supabase
        .from('specification')
        .select('*')
        .eq('job_id', jobId);
      if (se) throw se;
      specs
        ?.slice()
        .sort((a, b) => (a.code_number || 0) - (b.code_number || 0))
        .forEach((s) =>
          ws.addRow([s.sor_code, s.location, s.notes, s.description, s.quantity, s.type_of_works, s.unit])
        );

      ws.eachRow((r) =>
        r.eachCell((c) => {
          c.alignment = { wrapText: true, vertical: 'middle' };
        })
      );
      [15, 20, 25, 40, 8, 20, 10].forEach((w, i) => (ws.getColumn(i + 1).width = w));
      ws.eachRow((r) => {
        if (!r.height || r.height < 30) r.height = 30;
      });

const buf = await wb.xlsx.writeBuffer();
      setProgressState((p) => ({ ...p, status: 'uploading' }));
      const typePrefix = getTypePrefix(jobDetails?.type || '');
      const name = await getUniqueFilename(`${typePrefix}FullSpecification`);
      const url = await uploadExcelFile(`${typePrefix}FullSpecification`, buf, name);
      if (url) {
        setGeneratedFiles((p) => [...p, { name, url }]);
        toast.success('Full Specification generated');
      }
      setProgressState((p) => ({ ...p, status: 'done' }));
      setTimeout(() => setShowProgressModal(false), 1500);
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Full Specification');
      setShowProgressModal(false);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateFullSpecWithCurrency = async () => {
    setIsGenerating(true);
    setShowProgressModal(true);
    await new Promise((r) => setTimeout(r, 50));
    setProgressState({
      type: 'Full Specification (with £)',
      current: 0,
      total: 1,
      status: 'processing',
    });

    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Full Specification £');

      ws.addRow(['Job Number:', jobDetails?.job_number ?? '']);
      ws.addRow(['Type:', jobDetails?.type ?? '']);
      ws.addRow(['Address:', jobDetails?.address ?? '']);
      ws.addRow([]);

const head = ws.addRow([
        '', 'SOR Code', 'Location', 'Notes', 'Description', 'QT', 'Type of Works', 'Unit',
        'Rate', 'Total (Excl. Disc.)', 'Discount', 'Total'
      ]);
      head.eachCell((c) => {
        c.font = { bold: true };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      });

      const { data: specs, error: se } = await supabase
        .from('specification')
        .select('*')
        .eq('job_id', jobId)
        .order('code_number', { ascending: true });
      if (se) throw se;

specs?.forEach((s) => {
        const totalExclDisc = (Number(s.rate) || 0) * (Number(s.quantity) || 0);
        const rate = Number(s.rate) || 0;
        const discount = Number(s.discount) || 0;
        const total = Number(s.total) || 0;
        
        // Check if code is omitted (has "O" marker or total is 0)
        const isCodeOmitted = isOmitted(s) || total === 0;
        
        const row = ws.addRow([
          isCodeOmitted ? 'O' : '', s.sor_code, s.location, s.notes, s.description,
          s.quantity, s.type_of_works, s.unit,
          rate, totalExclDisc, discount, total
        ]);
        
        const rowNum = row.number;
        
        // If omitted, color the entire row red with white text
        if (isCodeOmitted) {
          row.eachCell({ includeEmpty: true }, (cell) => {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFFF0000' }
            };
            cell.font = { color: { argb: 'FFFFFFFF' } };
          });
        }
        
        // Format currency columns to 2 decimal places
        ws.getCell(`I${rowNum}`).numFmt = '#,##0.00'; // Rate
        ws.getCell(`J${rowNum}`).numFmt = '#,##0.00'; // Total (Excl. Disc.)
        ws.getCell(`K${rowNum}`).numFmt = '#,##0.00'; // Discount
        ws.getCell(`L${rowNum}`).numFmt = '#,##0.00'; // Total
      });

      ws.eachRow((r) =>
        r.eachCell((c) => {
          c.alignment = { wrapText: true, vertical: 'middle' };
        })
      );
[5, 15, 20, 25, 40, 8, 20, 10, 10, 12, 10, 12].forEach((w, i) => (ws.getColumn(i + 1).width = w));
      ws.eachRow((r) => { if (!r.height || r.height < 30) r.height = 30; });

const buf = await wb.xlsx.writeBuffer();
      setProgressState((p) => ({ ...p, status: 'uploading' }));
      const typePrefix = getTypePrefix(jobDetails?.type || '');
      const name = await getUniqueFilename(`${typePrefix}FullSpecWithCurrency`);
      const url = await uploadExcelFile(`${typePrefix}FullSpecWithCurrency`, buf, name);
      if (url) {
        setGeneratedFiles((p) => [...p, { name, url }]);
        toast.success('Full Specification (with £) generated');
      }
      setProgressState((p) => ({ ...p, status: 'done' }));
      setTimeout(() => setShowProgressModal(false), 1500);
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Full Specification (with £)');
      setShowProgressModal(false);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateFullContractorSpecWithCurrency = async (name: string, sign: '+' | '-', pctStr: string) => {
    const val = Math.abs(parseFloat(pctStr || '0')) || 0;
    const pct = (sign === '-' ? -val : val) / 100;

    setIsGenerating(true);
    setShowProgressModal(true);
    await new Promise((r) => setTimeout(r, 50));
    setProgressState({
      type: 'Full Contractor Spec (with £)',
      current: 0,
      total: 1,
      status: 'processing',
    });

    try {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Full Contractor £');

      ws.addRow(['Job Number:', jobDetails?.job_number ?? '']);
      ws.addRow(['Type:', jobDetails?.type ?? '']);
      ws.addRow(['Address:', jobDetails?.address ?? '']);
      ws.addRow([]);

      const head = ws.addRow([
        'SOR Code','Location','Notes','Description','QT','Type of Works','Unit',
        'Rate','Discount','Total', '', '', 'Rate','Discount','Total (£)'
      ]);
      head.eachCell((c) => {
        c.font = { bold: true };
        c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      });

      ws.addRow([]); // row 6
      ws.getCell('N6').value = pct;
      ws.getCell('N6').numFmt = '0.00%';
      ws.getCell('O4').value = name || '';

      const { data: specs, error: se } = await supabase
        .from('specification')
        .select('*')
        .eq('job_id', jobId)
        .order('code_number', { ascending: true });
      if (se) throw se;

      specs?.forEach((s) => {
        const baseRate = Number(s.rate) || 0;
        const omitted =
          String(s.code_omitted || '').toUpperCase() === 'O' || Number(s.total || 0) === 0;

        ws.addRow([
          s.sor_code, s.location, s.notes, s.description,
          s.quantity, s.type_of_works, s.unit,
          s.rate, s.discount, s.total,
          '', '',
          baseRate, // M
          0,        // N
          0,        // O
        ]);

        const rowIdx = ws.lastRow!.number;

        ws.getCell(`M${rowIdx}`).numFmt = '£#,##0.00';
        ws.getCell(`N${rowIdx}`).numFmt = '£#,##0.00';
        ws.getCell(`O${rowIdx}`).numFmt = '£#,##0.00';

        if (omitted) {
          ws.getCell(`N${rowIdx}`).value = 0;
          ws.getCell(`O${rowIdx}`).value = 0;
        } else {
          ws.getCell(`N${rowIdx}`).value = { formula: `(M${rowIdx}*E${rowIdx})*($N$6)` };
          ws.getCell(`O${rowIdx}`).value = { formula: `IF(ISERROR(E${rowIdx}*M${rowIdx}+N${rowIdx}),0,E${rowIdx}*M${rowIdx}+N${rowIdx})` };
        }
      });

      ws.eachCell?.((c) => (c.alignment = { wrapText: true, vertical: 'middle' }));
      ws.eachRow((r) => r.eachCell((c) => (c.alignment = { wrapText: true, vertical: 'middle' })));
      [15,20,25,40,8,20,10,10,10,12,4,4,10,12,12].forEach((w,i) =>
        (ws.getColumn(i+1).width = w)
      );
      ws.eachRow((r) => { if (!r.height || r.height < 30) r.height = 30; });

const buf = await wb.xlsx.writeBuffer();
      setProgressState((p) => ({ ...p, status: 'uploading' }));
      const typePrefix = getTypePrefix(jobDetails?.type || '');
      const namePref = `${typePrefix}FullContractorSpecWithCurrency`;
      const fileName = await getUniqueFilename(namePref);
      const url = await uploadExcelFile(namePref, buf, fileName);
      if (url) {
        setGeneratedFiles((p) => [...p, { name: fileName, url }]);
        toast.success('Full Contractor Specification (with £) generated');
      }
      setProgressState((p) => ({ ...p, status: 'done' }));
      setTimeout(() => setShowProgressModal(false), 1500);
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Full Contractor Specification (with £)');
      setShowProgressModal(false);
    } finally {
      setIsGenerating(false);
    }
  };

  /* ─────────────────────────────────────────────
      2. Completion-File Generator (Excel)
     ───────────────────────────────────────────── */
  const handleGenerateCompletionFile = async () => {
    setIsGenerating(true);
    setShowProgressModal(true);
    await new Promise((r) => setTimeout(r, 50));

    const typePrefix = getTypePrefix(jobDetails?.type || '');
    const prefix = `${typePrefix}CompletionFile`;
    const uploadedParts: { name: string; url: string }[] = [];

    try {
      const { data: specsRaw, error: se } = await supabase
        .from('specification')
        .select('*')
        .eq('job_id', jobId);
      if (se) throw se;

      // <- NEW: exclude omitted codes entirely
      const specs = (specsRaw || []).filter((s) => !isOmitted(s));

      setProgressState({
        type: 'Completion File',
        current: 0,
        total: specs.length,
        status: 'processing',
      });

      const createWorkbook = async () => {
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('Completion File');

        const rsLogo = wb.addImage({
          base64: await fetchImageAsBase64(
            supabase.storage.from('job-images').getPublicUrl('logo/rscapp.png').data!.publicUrl
          ),
          extension: 'png',
        });
        ws.addImage(rsLogo, { tl: { col: 0, row: 0 }, ext: { width: 200, height: 200 } });

        const lqLogo = wb.addImage({
          base64: await fetchImageAsBase64(
            supabase.storage.from('job-images').getPublicUrl('logo/landqlogo.png').data!.publicUrl
          ),
          extension: 'png',
        });
        ws.addImage(lqLogo, { tl: { col: 3, row: 0 }, ext: { width: 200, height: 200 } });

        ws.getRow(1).height = 200;
        ws.getColumn(1).width = 30;
        ws.getColumn(4).width = 30;

        ws.getCell('A2').value = 'ADDRESS:';
        ws.getCell('A2').font = { bold: true };
        ws.getCell('B2').value = jobDetails?.address || '';
        ws.getCell('A3').value = 'Job Number:';
        ws.getCell('A3').font = { bold: true };
        ws.getCell('B3').value = jobDetails?.job_number || '';

        const head = ws.addRow(['Location', 'SOR Code', 'Notes', 'Description', 'QT', 'Unit']);
        head.eachCell((c) => {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } };
          c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          c.alignment = { horizontal: 'center' };
        });

        return { wb, ws };
      };

      let { wb, ws } = await createWorkbook();
      const maxW = 300;
      const maxH = 250;
      let processed = 0;

      for (const spec of specs) {
        ws.addRow([spec.location, spec.sor_code, spec.notes, spec.description, spec.quantity, spec.unit]);

        const { year, month } = getYearMonthFromStartDate();
        const baseFolder = `${year}/${month}/${jobDetails?.type}/${jobId}/specification/${spec.id}/`;

        const before = await getAllImageUrlsFromFolder(`${baseFolder}before/`);
        const afterN = await getAllImageUrlsFromFolder(`${baseFolder}afterNear/`);
        const afterF = await getAllImageUrlsFromFolder(`${baseFolder}afterFar/`);

        const images = [
          ...before.map((u) => ({ url: u, label: 'Before' })),
          ...afterN.map((u) => ({ url: u, label: 'After Near' })),
          ...afterF.map((u) => ({ url: u, label: 'After Far' })),
        ];

        if (images.length) {
          let rowIdx = ws.lastRow ? ws.lastRow.number + 1 : 1;
          let idx = 0;
          while (idx < images.length) {
            const slice = images.slice(idx, idx + 2);
            ws.getRow(rowIdx).height = 200;
            for (let i = 0; i < slice.length; i++) {
              const col = i * 3;
              try {
                const base64 = await fetchImageAsBase64(slice[i].url);
                const imgId = wb.addImage({
                  base64,
                  extension: slice[i].url.endsWith('.jpg') ? 'jpg' : 'png',
                });

                const { width: ow, height: oh } = await getImageDimensions(slice[i].url);
                let w = ow;
                let h = oh;
                const r = Math.min(maxW / w, maxH / h);
                if (r < 1) {
                  w *= r;
                  h *= r;
                }
                ws.addImage(imgId, {
                  tl: { col, row: rowIdx - 1 },
                  ext: { width: w, height: h },
                });
                ws.getRow(rowIdx).height = Math.max(60, Math.min(180, h / 0.75));
              } catch (e) {
                console.error('Image insert error', e);
              }
            }
            idx += 2;
            rowIdx += 1;
          }
          ws.addRow([]);
        }

        processed += 1;
        setProgressState((p) => ({ ...p, current: processed }));

        if ((await wb.xlsx.writeBuffer()).byteLength >= FILE_SIZE_THRESHOLD) {
          const part = await finalizeAndUploadWorkbook(wb, prefix);
          if (part) uploadedParts.push(part);
          const tmp = await createWorkbook();
          wb = tmp.wb;
          ws = tmp.ws;
        }
      }

      const remainder = await finalizeAndUploadWorkbook(wb, prefix);
      if (remainder) uploadedParts.push(remainder);

      setProgressState((p) => ({ ...p, status: 'done' }));
      setTimeout(() => setShowProgressModal(false), 1500);
      setGeneratedFiles((p) => [...p, ...uploadedParts]);
      toast.success('Completion File generated');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Completion File');
      setShowProgressModal(false);
    } finally {
      setIsGenerating(false);
    }
  };

  /* ─────────────────────────────────────────────
      Completion-File PDF
     ───────────────────────────────────────────── */
  const handleGenerateCompletionFilePdf = async () => {
    const MARGIN = 10;
    setIsGenerating(true);
    setShowProgressModal(true);
    await new Promise((r) => setTimeout(r, 50));
    setProgressState({ type: 'Completion File (PDF)', current: 0, total: 1, status: 'processing' });

    try {
      const { data: specsRaw, error: se } = await supabase
        .from('specification')
        .select('*')
        .eq('job_id', jobId);
      if (se) throw se;

      // <- NEW: exclude omitted codes entirely
      const specs = (specsRaw || []).filter((s) => !isOmitted(s));

      const doc = new jsPDF();
      const rsLogo64 = await fetchImageAsBase64(
        supabase.storage.from('job-images').getPublicUrl('logo/rscapp.png').data!.publicUrl
      );
      const lqLogo64 = await fetchImageAsBase64(
        supabase.storage.from('job-images').getPublicUrl('logo/landqlogo.png').data!.publicUrl
      );
      doc.addImage(rsLogo64, 'PNG', 10, 10, 40, 20);
      doc.addImage(lqLogo64, 'PNG', 150, 10, 40, 20);
      doc.setFontSize(12);
      doc.text(`Job Number: ${jobDetails?.job_number}`, 10, 40);
      doc.text(`Type: ${jobDetails?.type}`, 10, 48);
      doc.text(`Address: ${jobDetails?.address}`, 10, 56);

      let currentY = 64;

      for (const spec of specs) {
        const singleRow = [[
          spec.location,
          spec.sor_code,
          spec.notes || '-',
          spec.description,
          String(spec.quantity),
          spec.unit || '-',
        ]];

        if (currentY + 30 > doc.internal.pageSize.getHeight() - MARGIN) {
          doc.addPage();
          currentY = MARGIN;
        }

        if (spec === specs[0]) {
          autoTable(doc, {
            startY: currentY,
            head: [['Location','SOR Code','Notes','Description','QT','Unit']],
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

        const { year, month } = getYearMonthFromStartDate();
        const folder = `${year}/${month}/${jobDetails!.type}/${jobId}/specification/${spec.id}/`;
        const images = [
          ...(await getAllImageUrlsFromFolder(folder + 'before/')),
          ...(await getAllImageUrlsFromFolder(folder + 'afterNear/')),
          ...(await getAllImageUrlsFromFolder(folder + 'afterFar/')),
        ];

        const MAX_W = doc.internal.pageSize.getWidth() - MARGIN * 2;
        const MAX_H = 150;

        for (const url of images) {
          if (currentY + 150 > doc.internal.pageSize.getHeight() - MARGIN) {
            doc.addPage();
            currentY = MARGIN;
          }
          if (!/\.(png|jpe?g)$/i.test(url)) continue;

          try {
            const b64 = await fetchImageAsBase64(url);
            const fmt = /\.png$/i.test(url) ? 'PNG' : 'JPEG';
            const { width: ow, height: oh } = await getImageDimensions(url);
            const ratio = Math.min(MAX_W / ow, MAX_H / oh, 1);
            const w = ow * ratio, h = oh * ratio;

            doc.addImage(b64, fmt, MARGIN, currentY, w, h);
            doc.setFontSize(9);
            doc.text(`${spec.sor_code} – ${spec.location}`, MARGIN, currentY + h + 12);
            currentY += h + 30;
          } catch (e) {
            console.warn('Skipping bad PDF image:', url, e);
          }
        }

        currentY += 10;
      }

      const pdfBlob = doc.output('blob');
      const typePrefix = getTypePrefix(jobDetails?.type || '');
      const name = await getUniquePdfFilename(`${typePrefix}CompletionFilePdf`);
      const { year, month } = getYearMonthFromStartDate();
      const full = `${year}/${month}/${jobDetails!.type}/${jobId}/FileGenerator/${name}`;
      const { error: upErr } = await supabase.storage.from('job-images').upload(full, pdfBlob, { upsert: true });
      if (upErr) throw upErr;

      const { data: pub } = supabase.storage.from('job-images').getPublicUrl(full);
      if (pub?.publicUrl) {
        setGeneratedFiles((f) => [...f, { name, url: pub.publicUrl }]);
        toast.success('Completion File (PDF) generated');
      }

      setProgressState((p) => ({ ...p, status: 'done' }));
      setTimeout(() => setShowProgressModal(false), 1500);
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Completion File (PDF)');
      setShowProgressModal(false);
    } finally {
      setIsGenerating(false);
    }
  };

  /* ─────────────────────────────────────────────
      3. During-Pictures Generator
     ───────────────────────────────────────────── */
  const handleGenerateDuringPictures = async () => {
    setIsGenerating(true);
    setShowProgressModal(true);
    await new Promise((r) => setTimeout(r, 50));

    const typePrefix = getTypePrefix(jobDetails?.type || '');
    const prefix = `${typePrefix}DuringPictures`;
    const uploadedParts: { name: string; url: string }[] = [];

    try {
      const { data: specsRaw, error: se } = await supabase
        .from('specification')
        .select('*')
        .eq('job_id', jobId);
      if (se) throw se;

      // <- NEW: ignore omitted codes entirely
      const specs = (specsRaw || []).filter((s) => !isOmitted(s));

      const all: { url: string; label: string }[] = [];
      for (const s of specs) {
        const { year, month } = getYearMonthFromStartDate();
        const baseFolder = `${year}/${month}/${jobDetails?.type}/${jobId}/specification/${s.id}/`;
        const during = await getAllImageUrlsFromFolder(`${baseFolder}during/`);
        all.push(...during.map((u) => ({ url: u, label: 'During' })));
      }

      setProgressState({
        type: 'During Pictures',
        current: 0,
        total: all.length,
        status: 'processing',
      });

      const makeWB = () => {
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('During Pictures');
        [1, 3, 5].forEach((c) => (ws.getColumn(c).width = 30));
        return { wb, ws };
      };

      let { wb, ws } = makeWB();
      const cols = [0, 2, 4];
      const maxW = 300;
      const maxH = 250;
      let i = 0;

      for (const img of all) {
        const row = 1 + Math.floor(i / 3) * 2;
        const colIdx = cols[i % 3];
        const colLetter = String.fromCharCode(65 + colIdx);
        ws.getCell(`${colLetter}${row}`).value = img.label;
        ws.getCell(`${colLetter}${row}`).font = { bold: true };

        try {
          const b64 = await fetchImageAsBase64(img.url);
          const imgId = wb.addImage({
            base64: b64,
            extension: img.url.endsWith('.jpg') ? 'jpg' : 'png',
          });
          ws.getRow(row + 1).height = 200;

          const { width: ow, height: oh } = await getImageDimensions(img.url);
          let w = ow;
          let h = oh;
          const r = Math.min(maxW / w, maxH / h);
          if (r < 1) {
            w *= r;
            h *= r;
          }
          ws.addImage(imgId, { tl: { col: colIdx, row }, ext: { width: w, height: h } });
        } catch (e) {
          console.error('During img error', e);
        }

        i += 1;
        setProgressState((p) => ({ ...p, current: i }));

        if ((await wb.xlsx.writeBuffer()).byteLength >= FILE_SIZE_THRESHOLD) {
          const part = await finalizeAndUploadWorkbook(wb, prefix);
          if (part) uploadedParts.push(part);
          const tmp = makeWB();
          wb = tmp.wb;
          ws = tmp.ws;
          i = 0;
        }
      }

      const leftover = await finalizeAndUploadWorkbook(wb, prefix);
      if (leftover) uploadedParts.push(leftover);

      setProgressState((p) => ({ ...p, status: 'done' }));
      setTimeout(() => setShowProgressModal(false), 1500);
      setGeneratedFiles((p) => [...p, ...uploadedParts]);
      toast.success('During Pictures generated');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate During Pictures');
      setShowProgressModal(false);
    } finally {
      setIsGenerating(false);
    }
  };

  /* ─────────────────────────────────────────────
      4. All-Pictures Generator
     ───────────────────────────────────────────── */
  const createAllPicturesWorkbook = (): { wb: ExcelJS.Workbook; ws: ExcelJS.Worksheet } => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('All Pictures');
    [1, 3, 5].forEach((c) => (ws.getColumn(c).width = 30));
    return { wb, ws };
  };

  const handleGenerateAllPictures = async () => {
    setIsGenerating(true);
    setShowProgressModal(true);
    await new Promise((r) => setTimeout(r, 50));

    const typePrefix = getTypePrefix(jobDetails?.type || '');
    const prefix = `${typePrefix}AllPictures`;
    const uploadedParts: { name: string; url: string }[] = [];

    let { wb, ws } = createAllPicturesWorkbook();
    const cols = [0, 2, 4];
    const maxW = 300;
    const maxH = 250;

    try {
      const { data: specsRaw, error: se } = await supabase
        .from('specification')
        .select('*')
        .eq('job_id', jobId);
      if (se) throw se;

      // <- NEW: exclude omitted codes entirely
      const specs = (specsRaw || []).filter((s) => !isOmitted(s));

      const imgs: { url: string; label: string }[] = [];
      for (const s of specs) {
        const { year, month } = getYearMonthFromStartDate();
        const base = `${year}/${month}/${jobDetails?.type}/${jobId}/specification/${s.id}/`;
        imgs.push(
          ...(await getAllImageUrlsFromFolder(`${base}before/`)).map((url) => ({ url, label: 'Before' })),
          ...(await getAllImageUrlsFromFolder(`${base}afterNear/`)).map((url) => ({ url, label: 'After Near' })),
          ...(await getAllImageUrlsFromFolder(`${base}afterFar/`)).map((url) => ({ url, label: 'After Far' })),
        );
      }

      setProgressState({ type: 'All Pictures', current: 0, total: imgs.length, status: 'processing' });

      let idx = 0;
      for (const img of imgs) {
        const row = 1 + Math.floor(idx / 3) * 2;
        const colIdx = cols[idx % 3];
        const colLetter = String.fromCharCode(65 + colIdx);
        ws.getCell(`${colLetter}${row}`).value = img.label;
        ws.getCell(`${colLetter}${row}`).font = { bold: true };

        try {
          const b64 = await fetchImageAsBase64(img.url);
          const imgId = wb.addImage({
            base64: b64,
            extension: img.url.endsWith('.jpg') ? 'jpg' : 'png',
          });
          ws.getRow(row + 1).height = 200;

          const { width: ow, height: oh } = await getImageDimensions(img.url);
          let w = ow;
          let h = oh;
          const r = Math.min(maxW / w, maxH / h);
          if (r < 1) {
            w *= r;
            h *= r;
          }
          ws.addImage(imgId, { tl: { col: colIdx, row }, ext: { width: w, height: h } });
        } catch (e) {
          console.error('All pic insert', e);
        }

        idx += 1;
        setProgressState((p) => ({ ...p, current: idx }));

        if ((await wb.xlsx.writeBuffer()).byteLength >= FILE_SIZE_THRESHOLD) {
          const part = await finalizeAndUploadWorkbook(wb, prefix);
          if (part) uploadedParts.push(part);
          const tmp = createAllPicturesWorkbook();
          wb = tmp.wb;
          ws = tmp.ws;
        }
      }

      const last = await finalizeAndUploadWorkbook(wb, prefix);
      if (last) uploadedParts.push(last);

      setProgressState((p) => ({ ...p, status: 'done' }));
      setTimeout(() => setShowProgressModal(false), 1500);
      setGeneratedFiles((p) => [...p, ...uploadedParts]);
      toast.success('All Pictures generated');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate All Pictures');
      setShowProgressModal(false);
    } finally {
      setIsGenerating(false);
    }
  };

  /* ─────────────────────────────────────────────
      5. Code File (selected codes only)
     ───────────────────────────────────────────── */
  const handleGenerateCodeFile = async (specIds: string[]) => {
    setIsGenerating(true);
    setShowProgressModal(true);
    await new Promise((r) => setTimeout(r, 50));

    const typePrefix = getTypePrefix(jobDetails?.type || '');
    const prefix = `${typePrefix}CodeFile`;
    const uploadedParts: { name: string; url: string }[] = [];

    try {
      const { data: specs, error: se } = await supabase
        .from('specification')
        .select('*')
        .in('id', specIds);
      if (se) throw se;

      const createWorkbook = async () => {
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('Code File');

        const rsLogo = wb.addImage({
          base64: await fetchImageAsBase64(
            supabase.storage.from('job-images').getPublicUrl('logo/rscapp.png').data!.publicUrl
          ),
          extension: 'png',
        });
        ws.addImage(rsLogo, { tl: { col: 0, row: 0 }, ext: { width: 200, height: 200 } });

        const lqLogo = wb.addImage({
          base64: await fetchImageAsBase64(
            supabase.storage.from('job-images').getPublicUrl('logo/landqlogo.png').data!.publicUrl
          ),
          extension: 'png',
        });
        ws.addImage(lqLogo, { tl: { col: 3, row: 0 }, ext: { width: 200, height: 200 } });

        ws.getRow(1).height = 200;
        ws.getColumn(1).width = 30;
        ws.getColumn(4).width = 30;

        ws.getCell('A2').value = 'ADDRESS:';
        ws.getCell('A2').font = { bold: true };
        ws.getCell('B2').value = jobDetails?.address || '';
        ws.getCell('A3').value = 'Job Number:';
        ws.getCell('A3').font = { bold: true };
        ws.getCell('B3').value = jobDetails?.job_number || '';

        const head = ws.addRow(['Location', 'SOR Code', 'Notes', 'Description', 'QT', 'Unit']);
        head.eachCell((c) => {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFF0000' } };
          c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
          c.alignment = { horizontal: 'center' };
        });

        return { wb, ws };
      };

      let { wb, ws } = await createWorkbook();
      let processed = 0;
      const maxW = 300, maxH = 250;

      for (const spec of specs ?? []) {
        ws.addRow([spec.location, spec.sor_code, spec.notes, spec.description, spec.quantity, spec.unit]);

        const { year, month } = getYearMonthFromStartDate();
        const baseFolder = `${year}/${month}/${jobDetails!.type}/${jobId}/specification/${spec.id}/`;
        const before = await getAllImageUrlsFromFolder(`${baseFolder}before/`);
        const afterN = await getAllImageUrlsFromFolder(`${baseFolder}afterNear/`);
        const afterF = await getAllImageUrlsFromFolder(`${baseFolder}afterFar/`);
        const during = await getAllImageUrlsFromFolder(`${baseFolder}during/`);
        const images = [
          ...before.map((u) => ({ url: u, label: 'Before' })),
          ...afterN.map((u) => ({ url: u, label: 'After Near' })),
          ...afterF.map((u) => ({ url: u, label: 'After Far' })),
          ...during.map((u) => ({ url: u, label: 'During' })),
        ];

        if (images.length) {
          let rowIdx = ws.lastRow!.number + 1;
          let idx = 0;
          while (idx < images.length) {
            const slice = images.slice(idx, idx + 2);
            ws.getRow(rowIdx).height = 200;
            for (let i = 0; i < slice.length; i++) {
              const { url } = slice[i];
              try {
                const b64 = await fetchImageAsBase64(url);
                const imgId = wb.addImage({
                  base64: b64,
                  extension: url.endsWith('.jpg') ? 'jpg' : 'png',
                });
                const { width: ow, height: oh } = await getImageDimensions(url);
                let w = ow, h = oh;
                const r = Math.min(maxW / w, maxH / h);
                if (r < 1) { w *= r; h *= r; }
                const col = i * 3;
                ws.addImage(imgId, { tl: { col, row: rowIdx - 1 }, ext: { width: w, height: h } });
                ws.getRow(rowIdx).height = Math.max(60, Math.min(180, h / 0.75));
              } catch (e) {
                console.error('CodeFile image insert error', e);
              }
            }
            idx += 2;
            rowIdx += 1;
          }
          ws.addRow([]);
        }

        processed += 1;
        setProgressState((p) => ({ ...p, current: processed }));

        if ((await wb.xlsx.writeBuffer()).byteLength >= FILE_SIZE_THRESHOLD) {
          const part = await finalizeAndUploadWorkbook(wb, prefix);
          part && uploadedParts.push(part);
          ({ wb, ws } = await createWorkbook());
        }
      }

      const remainder = await finalizeAndUploadWorkbook(wb, prefix);
      remainder && uploadedParts.push(remainder);

      setGeneratedFiles((prev) => [...prev, ...uploadedParts]);
      toast.success('Code File generated');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate Code File');
    } finally {
      setShowProgressModal(false);
      setIsGenerating(false);
    }
  };

  /* ─────────────────────────────────────────────
      Download All + Delete single
     ───────────────────────────────────────────── */
  const handleDownloadAll = async () => {
    setIsDownloading(true);
    setShowProgressModal(true);
    setProgressState({ type: 'Download All', current: 0, total: 1, status: 'processing' });

    try {
      const zip = new JSZip();
      for (const file of generatedFiles) {
        const res = await fetch(file.url);
        const blob = await res.blob();
        zip.file(file.name, blob);
      }
      const content = await zip.generateAsync({ type: 'blob' });
      saveAs(content, `generated-files-${jobId}.zip`);

      setProgressState((p) => ({ ...p, status: 'done' }));
      setTimeout(() => setShowProgressModal(false), 1500);
    } catch (e) {
      console.error('Download All error', e);
      toast.error('Failed to download all files');
      setShowProgressModal(false);
    } finally {
      setIsDownloading(false);
    }
  };

  /* ─────────────────────────────────────────────
      Render
     ───────────────────────────────────────────── */
  if (loading)
    return (
      <div className="flex h-64 items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );

  if (error)
    return (
      <div className="p-4 text-center">
        <p className="text-red-500">{error}</p>
        <Button onClick={() => navigate('/manager/jobs')} className="mt-4">
          Return to Jobs
        </Button>
      </div>
    );

  if (!jobDetails)
    return (
      <div className="p-4 text-center">
        <p className="text-red-500">Job not found</p>
        <Button onClick={() => navigate('/manager/jobs')} className="mt-4">
          Return to Jobs
        </Button>
      </div>
    );

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <section
        ref={sectionRef}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? 'motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]' : 'opacity-0'
        }`}
      >
        {/* Header (match command-deck look) */}
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}>
                  <Shield className="h-4 w-4" />
                  File Generator
                </span>
              </div>
              <div className={`${palette.subtle} text-sm`}>
                Job: <span className="font-medium text-white">{jobDetails.job_number}</span> &middot; {jobDetails.address}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Button
                variant="ghost"
                onClick={() => navigate(`/manager/job-details/${jobId}`)}
                leftIcon={<ArrowLeft size={18} />}
                className="hover:bg-white/5"
              >
                Go Back
              </Button>
            </div>
          </div>
        </header>

        {/* Generator Buttons Card */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex items-center gap-2 mb-6">
            <div className={`p-2 rounded-lg ${palette.accent}`}>
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold">Generate Files</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Button
              variant="primary"
              onClick={handleGenerateFullSpec}
              disabled={isGenerating}
              leftIcon={<FileSpreadsheet />}
              className="h-16"
            >
              Generate Full Specification (Operative)
            </Button>

            <Button
              variant="primary"
              onClick={handleGenerateFullSpecWithCurrency}
              disabled={isGenerating}
              leftIcon={<FileSpreadsheet />}
              className="h-16"
            >
              Generate Full Specification (with £)
            </Button>

            <Button
              variant="primary"
              onClick={() => setShowContractorModal(true)}
              disabled={isGenerating}
              leftIcon={<FileSpreadsheet />}
              className="h-16 bg-yellow-500 hover:bg-yellow-600 border-yellow-500"
            >
              Generate Full Contractor Specification (with £)
            </Button>

            <Button
              variant="primary"
              onClick={handleGenerateCompletionFile}
              disabled={isGenerating}
              leftIcon={<FileSpreadsheet />}
              className="h-16"
            >
              Generate Completion File (Excel)
            </Button>

            <Button
              variant="primary"
              onClick={handleGenerateCompletionFilePdf}
              disabled={isGenerating}
              leftIcon={<FileSpreadsheet />}
              className="h-16"
            >
              Generate Completion File (PDF)
            </Button>

            <Button
              variant="primary"
              onClick={handleGenerateDuringPictures}
              disabled={isGenerating}
              leftIcon={<FileSpreadsheet />}
              className="h-16"
            >
              Generate During Pictures
            </Button>

            <Button
              variant="primary"
              onClick={handleGenerateAllPictures}
              disabled={isGenerating}
              leftIcon={<FileSpreadsheet />}
              className="h-16"
            >
              Generate All Pictures
            </Button>

            <Button
              variant="primary"
              onClick={() => setShowCodeFileModal(true)}
              disabled={isGenerating}
              leftIcon={<FileSpreadsheet />}
              className="h-16"
            >
              Generate Code File (Select Codes)
            </Button>
          </div>
        </div>

        {/* Generated Files Card */}
        {generatedFiles.length > 0 && (
          <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Search size={18} className={palette.subtle} />
                <h2 className="text-xl font-semibold">Generated Files</h2>
              </div>
              <Button variant="secondary" onClick={handleDownloadAll} disabled={isGenerating || isDownloading}>
                Download All
              </Button>
            </div>

            <div className="space-y-2">
              {generatedFiles.map((f, i) => (
                <div key={i} className={`flex items-center justify-between rounded-xl p-4 border ${palette.border} ${palette.card}`}>
                  <span className="truncate">{f.name}</span>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" onClick={() => window.open(f.url, '_blank')} className="hover:bg-white/5">
                      Download
                    </Button>
                    <button
                      className="text-red-500 hover:text-red-300 font-bold text-xl leading-none px-2"
                      onClick={async () => {
                        if (!window.confirm(`Delete “${f.name}”?`)) return;
                        const { year, month } = getYearMonthFromStartDate();
                        const base = `${year}/${month}/${jobDetails!.type}/${jobDetails!.id}/FileGenerator/`;
                        const { error } = await supabase.storage.from('job-images').remove([`${base}${f.name}`]);
                        if (error) {
                          toast.error(`Failed to delete ${f.name}`);
                        } else {
                          toast.success(`${f.name} deleted`);
                          fetchGeneratedFiles();
                        }
                      }}
                      aria-label="Delete file"
                      title="Delete file"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Modals */}
      {showCodeFileModal && (
        <EnhancedModal
          isOpen
          onClose={() => setShowCodeFileModal(false)}
          title="Select the codes you want to generate the file for:"
          palette={palette}
        >
          <div className="max-h-60 overflow-y-auto mb-4">
            <label className="block mb-3">
              <input
                type="checkbox"
                className="mr-2"
                checked={selectedCodes.length === jobSorCodes.length && jobSorCodes.length > 0}
                onChange={(e) => {
                  if (e.target.checked) setSelectedCodes(jobSorCodes.map((c) => c.id));
                  else setSelectedCodes([]);
                }}
              />
              Select All
            </label>

            {jobSorCodes
              .slice()
              .sort((a, b) => a.code_number - b.code_number)
              .map((c) => (
                <label key={c.id} className="block mb-2">
                  <input
                    type="checkbox"
                    className="mr-2"
                    value={c.id}
                    checked={selectedCodes.includes(c.id)}
                    onChange={(e) =>
                      setSelectedCodes((sc) => (e.target.checked ? [...sc, c.id] : sc.filter((id) => id !== c.id)))
                    }
                  />
                  {`${c.code_number} - ${c.sor_code} - ${c.location}`}
                </label>
              ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowCodeFileModal(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button
              onClick={() => {
                setShowCodeFileModal(false);
                handleGenerateCodeFile(selectedCodes);
              }}
              disabled={selectedCodes.length === 0}
            >
              Generate
            </Button>
          </div>
        </EnhancedModal>
      )}

      {showContractorModal && (
        <ContractorModal
          name={contractorName}
          sign={contractorSign}
          percentStr={contractorPctStr}
          onChangeName={setContractorName}
          onChangeSign={setContractorSign}
          onChangePercentStr={setContractorPctStr}
          onCancel={() => setShowContractorModal(false)}
          onGenerate={() => {
            setShowContractorModal(false);
            handleGenerateFullContractorSpecWithCurrency(contractorName, contractorSign, contractorPctStr);
          }}
          palette={palette}
        />
      )}

      {/* Global Progress Overlay */}
      <ProgressOverlay
        isOpen={showProgressModal}
        type={progressState.type}
        current={progressState.current}
        total={progressState.total}
        status={progressState.status}
        palette={palette}
      />
    </div>
  );
}

export default FileGenerator;
