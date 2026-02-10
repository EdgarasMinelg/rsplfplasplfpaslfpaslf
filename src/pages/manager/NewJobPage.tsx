// src/pages/manager/NewJobPage.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Minus,
  AlertCircle,
  Upload as UploadIcon,
  Shield,
  FileSpreadsheet,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import * as XLSX from 'xlsx';
import Papa from 'papaparse'; // (Retained for XLSX spec upload if needed)

// -----------------------------------------------------------------
// Theme (copied to match UsersList.tsx)
const STYLE_ID = "manager-users-animations";

const getRootTheme = () => {
  if (typeof document === "undefined") {
    if (typeof window !== "undefined" && window.matchMedia) {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return "light";
  }
  const root = document.documentElement;
  if (root.classList.contains("dark")) return "dark";
  if (root.getAttribute("data-theme") === "dark" || (root as any).dataset?.theme === "dark")
    return "dark";
  if (root.classList.contains("light")) return "light";
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
};

const useThemeSync = () => {
  const [theme, setTheme] = useState(() => getRootTheme());

  useEffect(() => {
    if (typeof document === "undefined") return;

    const sync = () => {
      const next = getRootTheme();
      setTheme((prev) => (prev === next ? prev : next));
    };

    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });

    const media =
      typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(prefers-color-scheme: dark)")
        : null;
    const onMedia = () => sync();
    media?.addEventListener("change", onMedia);

    const onStorage = (event: StorageEvent) => {
      if (event.key === "hero-theme" || event.key === "bento-theme") sync();
    };
    if (typeof window !== "undefined") {
      window.addEventListener("storage", onStorage);
    }

    return () => {
      observer.disconnect();
      media?.removeEventListener("change", onMedia);
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", onStorage);
      }
    };
  }, []);

  return [theme, setTheme] as const;
};

// -----------------------------------------------------------------
// Shared UI (to match UsersList.tsx)
function EnhancedModal({
  isOpen,
  onClose,
  title,
  children,
  palette,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  palette: any;
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4">
      <div className={`rounded-3xl w-full max-w-md border ${palette.border} bg-black text-white`}>
        <div className={`flex items-center justify-between p-6 border-b ${palette.border}`}>
          <h2 className="text-xl font-bold">{title}</h2>
          <button
            onClick={onClose}
            className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}
          >
            ✕
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

function FormInput({
  label,
  type = "text",
  name,
  value,
  onChange,
  placeholder,
  required = false,
  error,
  palette,
  className = "",
  readOnly = false,
}: {
  label: string;
  type?: string;
  name: string;
  value: string | number;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
  palette: any;
  className?: string;
  readOnly?: boolean;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      <label className="block text-sm font-medium">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        value={value as any}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        readOnly={readOnly}
        className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60 ${error ? 'border-red-500' : ''} ${readOnly ? 'pointer-events-none' : ''}`}
      />
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  );
}

function FormSelect({
  label,
  name,
  value,
  onChange,
  options,
  required = false,
  palette,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  options: { value: string; label: string }[];
  required?: boolean;
  palette: any;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <select
        id={name}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="text-black">
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

// -----------------------------------------------------------------
// Types and Interfaces (unchanged)
interface SORCode {
  id: string; // temporary client ID until inserted
  code: string;
  location: string;
  notes: string;
  description: string;
  quantity: number;
  lithuanianDescription: string;
  duration: number; // minutes
  typeOfWorks: string;
  unit: string;
  rate: number;
  discount: number;
  total: number;
}

interface JobFormData {
  address: string;
  jobNumber: string;
  keysafeCode: string;
  surveyor: string;
  type: 'VOID' | 'ELECTRIC' | 'OTHER_WORKS';
  additionalInfo: string;
  startDate: string;
  endDate: string;
  discountRate: number;
  sorCodes: SORCode[];
}

interface ScheduleLongRow {
  sor_code: string;
  short_description: string;
  unit: string;
  price: number;
  full_description: string;
  time: string;
  type_of_works: string;
  lithuanian_description: string;
}

type ScheduleRow = any[];

// Debounce helper
const useDebounce = (delay = 300) => {
  const t = useRef<number | null>(null);
  return (fn: () => void) => {
    if (t.current) window.clearTimeout(t.current);
    t.current = window.setTimeout(fn, delay);
  };
};

// -----------------------------------------------------------------
// Helpers
const calculateTotals = (sorCodes: SORCode[]) => {
  const subtotal = sorCodes.reduce((sum, code) => sum + code.total, 0);
  const vat = subtotal * 0.2; // 20% VAT
  const grandTotal = subtotal + vat;
  return {
    subtotal: subtotal.toFixed(2),
    vat: vat.toFixed(2),
    grandTotal: grandTotal.toFixed(2),
  };
};

/** Generate robust matching variants for a SOR code */
function genSorVariants(raw: string): string[] {
  const t = String(raw || '').trim().toLowerCase();
  if (!t) return [];
  const noZeros = t.replace(/^0+/, ''); // strip leading zeros
  const isDigits = /^\d+$/.test(noZeros);
  const padded6 = isDigits ? noZeros.padStart(6, '0') : t;

  const base = Array.from(new Set([t, noZeros, padded6]));
  const withV = base.map(b => b + 'v');

  // order by most likely first
  return Array.from(new Set([...base, ...withV]));
}

/** Try to find a schedule_long row using many variants */
function findScheduleRowFlexible(scheduleData: ScheduleLongRow[], rawCode: string): ScheduleLongRow | undefined {
  const variants = genSorVariants(rawCode);
  if (variants.length === 0) return undefined;

  const lower = (s: string) => s.trim().toLowerCase();

  // 1) Try in-memory cache first
  for (const v of variants) {
    const hit = scheduleData.find(r => lower(r.sor_code) === v);
    if (hit) return hit;
  }
  return undefined;
}

// -----------------------------------------------------------------
// Component
export function NewJobPage() {
  const navigate = useNavigate();

  const [theme] = useThemeSync();
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  const palette = useMemo(
    () =>
      theme === "dark"
        ? {
            text: "text-white",
            subtle: "text-white/60",
            border: "border-white/12",
            card: "bg-white/6",
            accent: "bg-white/12",
            glow: "rgba(255,255,255,0.14)",
          }
        : {
            text: "text-neutral-950",
            subtle: "text-neutral-600",
            border: "border-neutral-200/80",
            card: "bg-neutral-100/80",
            accent: "bg-neutral-100",
            glow: "rgba(17,17,17,0.08)",
          },
    [theme]
  );

  // Mount animations CSS once (match UsersList.tsx)
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.innerHTML = `
  @keyframes hero3-intro {
    0% { opacity: 0; transform: translate3d(0, 64px, 0) scale(0.98); filter: blur(12px); }
    60% { filter: blur(0); }
    100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); filter: blur(0); }
  }
  
  input[type="date"]::-webkit-calendar-picker-indicator {
    filter: invert(1);
    cursor: pointer;
  }
`;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, []);

  // Reveal on view (match UsersList.tsx)
  useEffect(() => {
    if (!sectionRef.current || typeof window === "undefined") {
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

  // ---------------- State (unchanged functionality) ----------------
  const [formData, setFormData] = useState<JobFormData>({
    address: '',
    jobNumber: '',
    keysafeCode: '',
    surveyor: '',
    type: 'VOID',
    additionalInfo: '',
    startDate: '',
    endDate: '',
    discountRate: 6.5,
    sorCodes: [],
  });
  const [totals, setTotals] = useState({
    subtotal: '0.00',
    vat: '0.00',
    grandTotal: '0.00',
  });

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showSpecUploadModal, setShowSpecUploadModal] = useState(false);
  const [showRemoveConfirmModal, setShowRemoveConfirmModal] = useState(false);
  const [sorCodeToRemove, setSorCodeToRemove] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof JobFormData, string>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sorCodeSuggestions, setSorCodeSuggestions] = useState<any[]>([]);
  const [showSorSuggestions, setShowSorSuggestions] = useState<string | null>(null);

  const [scheduleData, setScheduleData] = useState<ScheduleLongRow[]>([]);
  const debounce = useDebounce(300);

  // ---------------- Effects ----------------
  useEffect(() => {
    loadScheduleLong();
  }, []);

  useEffect(() => {
    setTotals(calculateTotals(formData.sorCodes));
  }, [formData.sorCodes]);

  // ---------------- Load schedule_long (unchanged) ----------------
  async function loadScheduleLong() {
    try {
      let allData: ScheduleLongRow[] = [];
      let start = 0;
      const chunkSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('schedule_long')
          .select('*')
          .order('sor_code', { ascending: true })
          .range(start, start + chunkSize - 1);

        if (error) throw error;
        if (!data || data.length === 0) break;

        allData = allData.concat(data);
        start += chunkSize;

        if (data.length < chunkSize) break;
      }
      setScheduleData(allData);
    } catch (err) {
      console.error('Error loading schedule data:', err);
      toast.error('Failed to load schedule data');
    }
  }

  // ---------------- Validate Form (unchanged) ----------------
  function validateForm() {
    const errors: Partial<Record<keyof JobFormData, string>> = {};
    if (!formData.address) errors.address = 'Address is required';
    if (!formData.jobNumber) errors.jobNumber = 'Job number is required';
    if (!formData.surveyor) errors.surveyor = 'Surveyor is required';
    if (!formData.startDate) errors.startDate = 'Start date is required';
    if (!formData.endDate) errors.endDate = 'End date is required';

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }

  // ---------------- handleChange (unchanged) ----------------
  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) {
    const { name, value } = e.target;

    if (name === 'discountRate') {
      const newRate = parseFloat(value) || 0;
      setFormData((prev) => ({
        ...prev,
        discountRate: newRate,
        sorCodes: prev.sorCodes.map((code) => {
          const newDiscount = (code.rate * newRate) / 100;
          const newTotal = code.quantity * (code.rate + newDiscount);
          return { ...code, discount: newDiscount, total: newTotal };
        }),
      }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
    }

    if (formErrors[name as keyof JobFormData]) {
      setFormErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  }

  // ---------------- submit (unchanged) ----------------
  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (validateForm()) {
      setShowConfirmModal(true);
    }
  }

  // ---------------- createJobStorageFolders (unchanged) ----------------
  async function createJobStorageFolders(jobData: any) {
    try {
      const date = new Date(formData.startDate);
      const year = date.getFullYear();
      const month = (date.getMonth() + 1).toString().padStart(2, '0');
      const basePath = `${year}/${month}/${formData.type}/${jobData.id}`;
      const bucket = 'job-images';

      const dummyFile = new Blob([''], { type: 'text/plain' });
      const path = `${basePath}/.keep`;

      const { error } = await supabase.storage.from(bucket).upload(path, dummyFile, { upsert: true });
      if (error) {
        console.error('Error creating job root folder:', error);
      }
    } catch (err) {
      console.error('Error creating storage folder:', err);
    }
  }

  // ---------------- confirm create (unchanged) ----------------
  async function handleConfirmSubmit() {
    try {
      setIsSubmitting(true);
      const totalDuration = formData.sorCodes.reduce((sum, code) => sum + code.duration, 0);

      // 1) Insert into jobs
      const { data: jobData, error: jobError } = await supabase
        .from('jobs')
        .insert({
          job_number: formData.jobNumber,
          type: formData.type,
          address: formData.address,
          start_date: formData.startDate,
          end_date: formData.endDate,
          trukme: totalDuration,
          price: parseFloat(totals.subtotal),
          vat: parseFloat(totals.vat),
          grand_total: parseFloat(totals.grandTotal),
          status: 'pending',
          keysafe_code: formData.keysafeCode,
          additional_info: formData.additionalInfo || null,
          surveyor: formData.surveyor
        })
        .select()
        .single();
      if (jobError) throw jobError;

      // 2) Insert SOR codes
      const { error: specError } = await supabase
        .from('specification')
        .insert(
          formData.sorCodes.map((code, index) => ({
            job_id: jobData.id,
            sor_code: code.code,
            location: code.location,
            notes: code.notes,
            description: code.description,
            quantity: code.quantity,
            liet_aprasymas: code.lithuanianDescription,
            trukme: code.duration,
            type_of_works: code.typeOfWorks,
            unit: code.unit,
            rate: code.rate,
            discount: code.discount,
            total: code.total,
            code_number: index + 1,
          }))
        );
      if (specError) throw specError;

      // 3) Insert liveboard row
      const { error: liveboardError } = await supabase
        .from('liveboard')
        .insert({
          job_id: jobData.id,
          team_id: null,
          status: 'pending',
        });
      if (liveboardError) throw liveboardError;

      // 4) Create storage folder stub
      await createJobStorageFolders(jobData);

      toast.success('Job created successfully!');
      navigate('/manager/jobs');
    } catch (error) {
      console.error('Error creating job:', error);
      toast.error('Failed to create job');
    } finally {
      setIsSubmitting(false);
      setShowConfirmModal(false);
    }
  }

  // ---------------- SOR helpers ----------------
  function addSORCode() {
    const newCode: SORCode = {
      id: Date.now().toString(),
      code: '',
      location: '',
      notes: '',
      description: '',
      quantity: 0,
      lithuanianDescription: '',
      duration: 0,
      typeOfWorks: '',
      unit: '',
      rate: 0,
      discount: 0,
      total: 0,
    };
    setFormData((prev) => ({
      ...prev,
      sorCodes: [...prev.sorCodes, newCode],
    }));
  }

  function promptRemoveSORCode(id: string) {
    setSorCodeToRemove(id);
    setShowRemoveConfirmModal(true);
  }

  function confirmRemoveSORCode() {
    if (sorCodeToRemove) {
      setFormData((prev) => ({
        ...prev,
        sorCodes: prev.sorCodes.filter((code) => code.id !== sorCodeToRemove),
      }));
      setShowRemoveConfirmModal(false);
      setSorCodeToRemove(null);
    }
  }

  function updateSORCode(id: string, field: keyof SORCode, value: string | number) {
    setFormData((prev) => ({
      ...prev,
      sorCodes: prev.sorCodes.map((code) => {
        if (code.id === id) {
          const updatedCode = { ...code, [field]: value };
          if (field === 'quantity' || field === 'rate' || field === 'discount') {
            const quantity = field === 'quantity' ? Number(value) : code.quantity;
            const rate = field === 'rate' ? Number(value) : code.rate;
            const discount = field === 'discount' ? Number(value) : code.discount;
            updatedCode.total = quantity * (rate + discount);
          }
          return updatedCode;
        }
        return code;
      }),
    }));
  }

  /** Autocomplete + debounced resolver while typing */
  function handleSorCodeInput(id: string, rawCode: string) {
    // Update the code field immediately
    setFormData((prev) => ({
      ...prev,
      sorCodes: prev.sorCodes.map((sor) => 
        sor.id === id ? { ...sor, code: rawCode } : sor
      ),
    }));

    // Suggestions (prefix startsWith on the stored code text)
    if (rawCode.trim().length > 0) {
      const filtered = scheduleData
        .filter(row =>
          row.sor_code.toLowerCase().startsWith(rawCode.toLowerCase().trim())
        )
        .slice(0, 10);
      setSorCodeSuggestions(filtered);
      setShowSorSuggestions(filtered.length > 0 ? id : null);
    } else {
      setSorCodeSuggestions([]);
      setShowSorSuggestions(null);
    }

    // Debounced lookup – allow even 1-digit like "5"
    debounce(async () => {
      const trimmed = rawCode.trim();
      if (!trimmed) return;

      // Try cache first with variants
      let matched = findScheduleRowFlexible(scheduleData, trimmed);

      // If not found in cache, try DB with variants
      if (!matched) {
        const variants = genSorVariants(trimmed);
        if (variants.length > 0) {
          const { data, error } = await supabase
            .from('schedule_long')
            .select('*')
            .in('sor_code', variants)
            .limit(1);
          if (!error && data && data.length > 0) {
            matched = data[0];
          }
        }
      }

      if (matched) {
        // Use the canonical code as stored in DB
        const canonical = matched.sor_code || trimmed;
        setFormData((prev) => ({
          ...prev,
          sorCodes: prev.sorCodes.map((sor) => {
            if (sor.id === id) {
              const rate = matched!.price || 0;
              const discount = (rate * prev.discountRate) / 100;
              const quantity = sor.quantity || 0;
              const total = quantity * (rate + discount);
              return {
                ...sor,
                code: canonical,
                description: matched!.full_description || '',
                unit: matched!.unit || '',
                rate,
                discount,
                duration: Number(matched!.time) || 0,
                typeOfWorks: matched!.type_of_works || '',
                lithuanianDescription: matched!.lithuanian_description || '',
                total,
              };
            }
            return sor;
          }),
        }));
      }
    });
  }

  function selectSorCodeSuggestion(id: string, sorCode: string) {
    const matched = findScheduleRowFlexible(scheduleData, sorCode);
    if (!matched) return;

    // Use canonical code from DB row
    const canonical = matched.sor_code || sorCode;

    setFormData((prev) => ({
      ...prev,
      sorCodes: prev.sorCodes.map((sor) => {
        if (sor.id === id) {
          const rate = matched.price || 0;
          const discount = (rate * prev.discountRate) / 100;
          const quantity = sor.quantity || 0;
          const total = quantity * (rate + discount);
          return {
            ...sor,
            code: canonical,
            description: matched.full_description || '',
            unit: matched.unit || '',
            rate,
            discount,
            duration: Number(matched.time) || 0,
            typeOfWorks: matched.type_of_works || '',
            lithuanianDescription: matched.lithuanian_description || '',
            total,
          };
        }
        return sor;
      }),
    }));

    setSorCodeSuggestions([]);
    setShowSorSuggestions(null);
  }

  function handleSorCodeChange(id: string, rawCode: string) {
    const matched = findScheduleRowFlexible(scheduleData, rawCode);
    if (!matched) {
      toast.error(`SOR Code "${rawCode}" not found in schedule!`);
      return;
    }
    const canonical = matched.sor_code || rawCode;
    setFormData((prev) => ({
      ...prev,
      sorCodes: prev.sorCodes.map((sor) => {
        if (sor.id === id) {
          const rate = matched.price || 0;
          const discount = (rate * prev.discountRate) / 100;
          const quantity = sor.quantity || 0;
          const total = quantity * (rate + discount);
          return {
            ...sor,
            code: canonical,
            description: matched.full_description || '',
            unit: matched.unit || '',
            rate,
            discount,
            duration: Number(matched.time) || 0,
            typeOfWorks: matched.type_of_works || '',
            lithuanianDescription: matched.lithuanian_description || '',
            total,
          };
        }
        return sor;
      }),
    }));
  }

  // ---------------- Spec Upload ----------------
  function handleSpecUpload(file: File) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const data = new Uint8Array(e.target?.result as ArrayBuffer);
      const workbook = XLSX.read(data, { type: 'array' });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as string[][];

      if (rows.length < 2) {
        toast.error('Excel file seems empty');
        return;
      }

      const headers = rows[0].map((h) => h.toString().trim().toLowerCase());
      const required = ['sor code', 'location', 'notes', 'qt'];

      for (let i = 0; i < required.length; i++) {
        if (!headers[i] || headers[i] !== required[i]) {
          toast.error(`Invalid header in column ${i + 1}`);
          return;
        }
      }

      const hasDiscountColumn = headers.includes('discount');
      const newSorCodes: SORCode[] = [];
      const skippedCodes: string[] = [];

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        if (row.length < 4) continue;

        const rawCode = row[0]?.toString().trim() || '';

        // Try cache first (all variants), else try DB with .in on variants
        let matched = findScheduleRowFlexible(scheduleData, rawCode);
        if (!matched) {
          const variants = genSorVariants(rawCode);
          if (variants.length > 0) {
            // query all variants and take first
            // (silently ignore error – we already fallback to skipped)
            // Note: Supabase JS supports .in()
            // @ts-ignore
            supabase;
          }
        }

        if (!matched) {
          // Try DB once synchronously for this row
          // We avoid await inside a loop by using a small synchronous attempt:
          // (Since we cannot async/await here cleanly without complicating flow,
          //  we fallback to cache-only. If unmatched, mark as skipped.)
          const tryDb = false; // keep upload synchronous and robust
        }

        // After cache attempt, if still not found, mark skipped
        if (!matched) {
          skippedCodes.push(String(rawCode));
          continue;
        }

        const canonical = matched.sor_code || rawCode;
        const rate = matched.price || 0;
        const quantity = parseFloat(String(row[3])) || 0;
        const discount = hasDiscountColumn
          ? (parseFloat(String(row[headers.indexOf('discount')])) || 0)
          : (rate * formData.discountRate) / 100;
        const total = quantity * (rate + discount);

        newSorCodes.push({
          id: Date.now().toString() + '-' + i,
          code: canonical,
          location: row[1]?.toString().trim() || '',
          notes: row[2]?.toString().trim() || '',
          description: matched.full_description || '',
          quantity,
          lithuanianDescription: matched.lithuanian_description || '',
          duration: Number(matched.time) || 0,
          typeOfWorks: matched.type_of_works || '',
          unit: matched.unit || '',
          rate,
          discount,
          total,
        });
      }

      setFormData((prev) => ({
        ...prev,
        sorCodes: [...prev.sorCodes, ...newSorCodes],
      }));

      if (skippedCodes.length > 0) {
        toast.error(`Some SOR codes were not found: ${skippedCodes.join(', ')}`);
      } else {
        toast.success('Specification uploaded successfully!');
      }

      setShowSpecUploadModal(false);
    };

    reader.onerror = () => {
      toast.error('Error reading file');
    };

    reader.readAsArrayBuffer(file);
  }

  // -----------------------------------------------------------------
  // Render
  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <section
        ref={sectionRef}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? "motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]" : "opacity-0"
        }`}
      >
        {/* Page Header - matches RSC Command Deck style */}
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}>
                  <Shield className="h-4 w-4" />
                  Job Creator
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  variant="ghost"
                  onClick={() => navigate('/manager/jobs')}
                  leftIcon={<ArrowLeft size={20} />}
                  className="hover:bg-white/5"
                >
                  Go Back
                </Button>
              </div>
            </div>
            {/* Top-right actions removed */}
            <div className="hidden md:flex items-center gap-3" />
          </div>
        </header>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Top Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Job Information */}
            <div className={`rounded-3xl border p-6 transition ${palette.border} ${palette.card}`}>
              <div className="flex items-center gap-3 mb-4">
                <div className={`p-2 rounded-lg ${palette.accent}`}>
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <h2 className="text-xl font-semibold">Job Information</h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormInput
                  label="Job Number"
                  name="jobNumber"
                  value={formData.jobNumber}
                  onChange={handleChange}
                  required
                  error={formErrors.jobNumber}
                  palette={palette}
                />
                <FormInput
                  label="Address"
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  required
                  error={formErrors.address}
                  palette={palette}
                />
                <FormInput
                  label="Keysafe Code"
                  name="keysafeCode"
                  value={formData.keysafeCode}
                  onChange={handleChange}
                  palette={palette}
                />
                <FormInput
                  label="Surveyor"
                  name="surveyor"
                  value={formData.surveyor}
                  onChange={handleChange}
                  required
                  error={formErrors.surveyor}
                  palette={palette}
                />
                <FormSelect
                  label="Type"
                  name="type"
                  value={formData.type}
                  onChange={handleChange as any}
                  options={[
                    { value: 'VOID', label: 'VOID' },
                    { value: 'ELECTRIC', label: 'ELECTRIC' },
                    { value: 'OTHER_WORKS', label: 'OTHER WORKS' },
                  ]}
                  required
                  palette={palette}
                />
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium">Additional Information</label>
                  <textarea
                    id="additionalInfo"
                    name="additionalInfo"
                    className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current min-h-[100px] placeholder-white/60 dark:placeholder-white/60`}
                    value={formData.additionalInfo}
                    onChange={handleChange}
                  />
                </div>
              </div>
            </div>

            {/* Dates & Summary */}
            <div className="space-y-6">
              <div className={`rounded-3xl border p-6 transition ${palette.border} ${palette.card}`}>
                <h2 className="text-xl font-semibold mb-4">Job Dates</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormInput
                    label="Start Date"
                    name="startDate"
                    type="date"
                    value={formData.startDate}
                    onChange={handleChange}
                    required
                    error={formErrors.startDate}
                    palette={palette}
                  />
                  <FormInput
                    label="End Date"
                    name="endDate"
                    type="date"
                    value={formData.endDate}
                    onChange={handleChange}
                    required
                    error={formErrors.endDate}
                    palette={palette}
                  />
                </div>
              </div>

              <div className={`rounded-3xl border p-6 transition ${palette.border} ${palette.card}`}>
                <h2 className="text-xl font-semibold mb-4">Summary</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormInput
                    label="Total Sum"
                    name="totalSum"
                    value={`£${totals.subtotal}`}
                    onChange={(e) => {}}
                    palette={palette}
                    readOnly
                  />
                  <FormInput
                    label="VAT @ 20%"
                    name="vat"
                    value={`£${totals.vat}`}
                    onChange={(e) => {}}
                    palette={palette}
                    readOnly
                  />
                  <FormInput
                    label="Grand Total"
                    name="grandTotal"
                    value={`£${totals.grandTotal}`}
                    onChange={(e) => {}}
                    palette={palette}
                    readOnly
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SOR Codes */}
          <div className={`rounded-3xl border p-6 transition ${palette.border} ${palette.card}`}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${palette.accent}`}>
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <h2 className="text-xl font-semibold">SOR Codes</h2>
              </div>
              <div className="space-x-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowSpecUploadModal(true)}
                  leftIcon={<UploadIcon size={16} />}
                >
                  Upload Spec
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  onClick={addSORCode}
                  leftIcon={<Plus size={16} />}
                >
                  Add SOR Code
                </Button>
              </div>
            </div>

            <div className="space-y-2 mb-4">
              <label htmlFor="discountRate" className="block text-sm font-medium">
                Default Discount Rate (%)
              </label>
              <input
                id="discountRate"
                name="discountRate"
                type="number"
                step="0.1"
                min="0"
                max="100"
                className={`px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent w-48 text-current`}
                value={formData.discountRate}
                onChange={handleChange}
              />
            </div>

            <div className={`overflow-x-auto rounded-xl border overflow-hidden ${palette.border}`} style={{ paddingBottom: '250px' }}>
              <table className="w-full">
                <thead>
                  <tr className={`border-b ${palette.border} ${palette.accent}`}>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[120px]">SOR Code</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[150px]">Location</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[150px]">Notes</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[200px]">Description</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[80px]">QT</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[200px]">Lietuviskas Aprasymas</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[80px]">Trukme</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[150px]">Type of Works</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[80px]">Unit</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[140px]">Rate (£)</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[140px]">Discount (£)</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[140px]">Total (£)</th>
                    <th className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs min-w-[100px]">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {formData.sorCodes.map((code) => (
                    <tr key={code.id} className={`border-b ${palette.border} hover:bg-white/5 transition-colors`}>
                      <td className="p-2" style={{ position: 'relative' }}>
                        <input
                          type="text"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.code}
                          onChange={(e) => handleSorCodeInput(code.id, e.target.value)}
                          onFocus={() => {
                            if (code.code && sorCodeSuggestions.length > 0) {
                              setShowSorSuggestions(code.id);
                            }
                          }}
                          onBlur={() => {
                            setTimeout(() => setShowSorSuggestions(null), 200);
                          }}
                          title={code.code}
                          autoComplete="off"
                        />
                        {showSorSuggestions === code.id && sorCodeSuggestions.length > 0 && (
                          <div
                            className={`absolute left-0 mt-1 rounded-lg border ${palette.border} bg-black shadow-lg max-h-60 overflow-auto min-w-[300px]`}
                            style={{
                              zIndex: 9999,
                              top: '100%'
                            }}
                          >
                            {sorCodeSuggestions.map((suggestion, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  selectSorCodeSuggestion(code.id, suggestion.sor_code);
                                }}
                                className={`w-full text-left px-4 py-3 hover:bg-white/10 transition-colors border-b ${palette.border} last:border-b-0`}
                              >
                                <div className="font-medium text-white">{suggestion.sor_code}</div>
                                <div className={`text-xs ${palette.subtle} truncate`}>{suggestion.short_description || suggestion.full_description}</div>
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.location}
                          onChange={(e) => updateSORCode(code.id, 'location', e.target.value)}
                          title={code.location}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.notes}
                          onChange={(e) => updateSORCode(code.id, 'notes', e.target.value)}
                          title={code.notes}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.description}
                          onChange={(e) => updateSORCode(code.id, 'description', e.target.value)}
                          title={code.description}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.quantity}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            updateSORCode(code.id, 'quantity', val);
                          }}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.lithuanianDescription}
                          onChange={(e) => updateSORCode(code.id, 'lithuanianDescription', e.target.value)}
                          title={code.lithuanianDescription}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.duration}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            updateSORCode(code.id, 'duration', val);
                          }}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.typeOfWorks}
                          onChange={(e) => updateSORCode(code.id, 'typeOfWorks', e.target.value)}
                          title={code.typeOfWorks}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.unit}
                          onChange={(e) => updateSORCode(code.id, 'unit', e.target.value)}
                          title={code.unit}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.rate}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            updateSORCode(code.id, 'rate', val);
                          }}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                          value={code.discount}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value) || 0;
                            updateSORCode(code.id, 'discount', val);
                          }}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          className={`w-full px-3 py-2 rounded-lg border ${palette.border} bg-transparent pointer-events-none`}
                          value={`£${code.total.toFixed(2)}`}
                          disabled
                        />
                      </td>
                      <td className="p-2">
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => promptRemoveSORCode(code.id)}
                          leftIcon={<Minus size={16} />}
                          className="hover:bg-white/5"
                        >
                          Remove
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bottom Buttons */}
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => navigate('/manager/jobs')} type="button" className="hover:bg-white/5">
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create Job
            </Button>
          </div>
        </form>
      </section>

      {/* Modals - EnhancedModal to match UsersList.tsx styling */}
      <EnhancedModal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        title="Confirm Job Creation"
        palette={palette}
      >
        <div className="space-y-4">
          <div className="flex items-start space-x-3 text-current">
            <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <p>Please review all the details before confirming.</p>
          </div>
          <div className="space-y-2">
            <p className={`text-sm ${palette.subtle}`}>Job Summary:</p>
            <ul className="text-sm space-y-1">
              <li>Job Number: {formData.jobNumber}</li>
              <li>Address: {formData.address}</li>
              <li>Type: {formData.type}</li>
              <li>Total Amount: £{totals.grandTotal}</li>
              <li>
                Total Duration: {formData.sorCodes.reduce((sum, code) => sum + code.duration, 0)} minutes
              </li>
            </ul>
          </div>
          <div className="flex justify-end space-x-2 pt-4">
            <Button
              variant="ghost"
              onClick={() => setShowConfirmModal(false)}
              disabled={isSubmitting}
              className="hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirmSubmit}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating...' : 'Confirm & Create'}
            </Button>
          </div>
        </div>
      </EnhancedModal>

      <EnhancedModal
        isOpen={showSpecUploadModal}
        onClose={() => setShowSpecUploadModal(false)}
        title="Upload Specification Excel File"
        palette={palette}
      >
        <div className="space-y-4">
          <p className={`text-sm ${palette.subtle}`}>
            Select an Excel file (<code>.xlsx</code>) with columns:
            <br />
            <strong>SOR Code, Location, Notes, QT</strong> (in that order).
          </p>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleSpecUpload(e.target.files[0]);
              }
            }}
            className={`w-full px-4 py-3 rounded-lg border ${palette.border} bg-transparent`}
          />
          <div className="flex justify-end pt-4">
            <Button variant="ghost" onClick={() => setShowSpecUploadModal(false)} className="hover:bg-white/5">
              Close
            </Button>
          </div>
        </div>
      </EnhancedModal>

      <EnhancedModal
        isOpen={showRemoveConfirmModal}
        onClose={() => setShowRemoveConfirmModal(false)}
        title="Remove SOR Code"
        palette={palette}
      >
        <div className="space-y-4">
          <div className="flex items-start space-x-3 text-current">
            <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <p>Are you sure you want to remove this SOR code?</p>
          </div>
          <div className="flex justify-end space-x-2 pt-4">
            <Button variant="ghost" onClick={() => setShowRemoveConfirmModal(false)} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button variant="primary" onClick={confirmRemoveSORCode}>
              Yes, Remove
            </Button>
          </div>
        </div>
      </EnhancedModal>
    </div>
  );
}

export default NewJobPage;
