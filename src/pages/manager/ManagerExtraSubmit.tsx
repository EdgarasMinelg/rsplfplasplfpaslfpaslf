// src/pages/manager/ManagerExtraSubmit.tsx
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Camera,
  Check,
  Clock,
  ChevronLeft,
  ChevronRight,
  Shield,
  X,
  ChevronDown,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { toast, Toaster } from 'react-hot-toast';

/* -----------------------------
   Theme & Utilities (match UsersList)
----------------------------- */
const getRootTheme = () => {
  if (typeof document === "undefined") {
    if (typeof window !== "undefined" && window.matchMedia) {
      return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return "light";
  }
  const root = document.documentElement;
  if (root.classList.contains("dark")) return "dark";
  if (root.getAttribute("data-theme") === "dark" || (root as any).dataset?.theme === "dark") return "dark";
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

/* -----------------------------
   Enhanced Modal (solid black popup background) — matches UsersList
----------------------------- */
function EnhancedModal({
  isOpen,
  onClose,
  title,
  children,
  palette,
  maxWidth = "max-w-lg",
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

/* -----------------------------
   Custom Dropdown Component (Dark Theme Compatible)
----------------------------- */
function CustomDropdown({
  value,
  onChange,
  options,
  placeholder,
  palette,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder: string;
  palette: any;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-left flex items-center justify-between`}
      >
        <span className={value ? '' : palette.subtle}>
          {value || placeholder}
        </span>
        <ChevronDown size={18} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      
      {isOpen && (
        <div className={`absolute z-50 w-full mt-1 rounded-lg border ${palette.border} bg-black shadow-lg max-h-60 overflow-auto`}>
          {options.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                onChange(option);
                setIsOpen(false);
              }}
              className={`w-full text-left px-4 py-3 hover:bg-white/10 transition-colors border-b ${palette.border} last:border-b-0 ${
                value === option ? 'bg-white/20 text-white' : 'text-white'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* -----------------------------
   Ordering helpers (NEW)
----------------------------- */
type OrderArr = number[];

function parseOrder(input?: string | null): OrderArr {
  if (!input) return [Number.POSITIVE_INFINITY];
  // Trim, remove stray spaces, keep digits & dots
  const clean = String(input).trim();
  if (!clean) return [Number.POSITIVE_INFINITY];
  return clean
    .split('.')
    .map(s => {
      const n = Number(s.replace(/[^\d\-]/g, ''));
      return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
    });
}

function cmpOrder(a: OrderArr | undefined, b: OrderArr | undefined): number {
  const A = (a && a.length ? a : [Number.POSITIVE_INFINITY]);
  const B = (b && b.length ? b : [Number.POSITIVE_INFINITY]);
  const len = Math.max(A.length, B.length);
  for (let i = 0; i < len; i++) {
    const ai = (i < A.length ? A[i] : 0);
    const bi = (i < B.length ? B[i] : 0);
    if (ai < bi) return -1;
    if (ai > bi) return 1;
  }
  return 0;
}

function minOrder(current: OrderArr | undefined, candidate: OrderArr): OrderArr {
  if (!current) return candidate;
  return cmpOrder(candidate, current) < 0 ? candidate : current;
}

/* -----------------------------
   Types (unchanged functionality, but we add "order" on nodes)
----------------------------- */
interface Job {
  id: string;
  job_number: string;
  address: string;
  type: string;
  start_date: string;
}

interface SORCode {
  sor_code: string;
  description: string;
  unit: string;
  order?: OrderArr;
}

interface Subcategory2 { name: string; sorCodes: SORCode[]; order?: OrderArr }
interface Subcategory1 { name: string; subcategories2: Subcategory2[]; order?: OrderArr }
interface Category      { name: string; subcategories1: Subcategory1[]; order?: OrderArr }
interface LocationData  { id: string; name: string; categories: Category[]; order?: OrderArr }

interface SelectedExtra {
  location: string;
  category: string;
  subcategory1: string;
  subcategory2: string;
  sorCode: string;
  description: string;
  unit: string;
  quantity: number;
  notes: string;
  pictures: File[];
}

interface ExtraSubmission {
  id: string;
  sor_code: string;
  location: string;
  category: string;
  note: string | null;
  status: string;
}

/* -----------------------------
   Component
----------------------------- */
export function ManagerExtraSubmit() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate  = useNavigate();
  const wizardRef = useRef<HTMLDivElement>(null);

  // Theme + palette (match UsersList)
  const [theme] = useThemeSync();
  const palette = useMemo(
    () =>
      theme === "dark"
        ? {
            text: "text-white",
            subtle: "text-white/60",
            border: "border-white/12",
            card: "bg-white/6",
            accent: "bg-white/12",
          }
        : {
            text: "text-neutral-950",
            subtle: "text-neutral-600",
            border: "border-neutral-200/80",
            card: "bg-neutral-100/80",
            accent: "bg-neutral-100",
          },
    [theme]
  );

  /** Job info */
  const [jobDetails, setJobDetails] = useState<Job|null>(null);
  const [loadingJob,  setLoadingJob]  = useState(true);
  const [errorJob,    setErrorJob]    = useState<string|null>(null);

  /** Catalog */
  const [locations,            setLocations]            = useState<LocationData[]>([]);
  const [selectedLocation,     setSelectedLocation]     = useState<string|null>(null);
  const [selectedCategory,     setSelectedCategory]     = useState<string|null>(null);
  const [selectedSubcategory1, setSelectedSubcategory1] = useState<string|null>(null);
  const [selectedSubcategory2, setSelectedSubcategory2] = useState<string|null>(null);

  /** Draft extra */
  const [draftExtra, setDraftExtra] = useState<SelectedExtra|null>(null);

  /** Submission state */
  const [isSubmitting, setIsSubmitting] = useState(false);

  /** Submitted extras */
  const [submittedExtras, setSubmittedExtras] = useState<ExtraSubmission[]>([]);
  const [loadingExtras,   setLoadingExtras]   = useState(true);
  const [errorExtras,     setErrorExtras]     = useState<string|null>(null);

  /** Wizard step */
  const [activeStep, setActiveStep] = useState(0);

  /** Upload modal */
  const [showUploadModal, setShowUploadModal]   = useState(false);
  
  /** Quick Add state */
  const [quickAddForm, setQuickAddForm] = useState({
    sorCode: '',
    location: '',
    quantity: 0,
    notes: '',
    pictures: [] as File[],
  });
  const [quickAddSubmitting, setQuickAddSubmitting] = useState(false);
  const [scheduleData, setScheduleData] = useState<any[]>([]);
  const [selectedImageFile, setSelectedImageFile] = useState<File|null>(null);
  const openUploadModal = () => setShowUploadModal(true);
  const cancelUpload    = () => { setShowUploadModal(false); setSelectedImageFile(null); };
  const confirmUpload   = () => {
    if (!draftExtra || !selectedImageFile) return;
    setDraftExtra({
      ...draftExtra,
      pictures: [...draftExtra.pictures, selectedImageFile],
    });
    cancelUpload();
  };

  /** Fetch job & catalog */
  useEffect(() => {
    if (!jobId) {
      setErrorJob('No job ID provided.');
      setLoadingJob(false);
      return;
    }
    fetchJobDetails(jobId);
    fetchExtraWorkCatalog();
  }, [jobId]);

  /** Fetch submitted extras once jobDetails arrives */
  useEffect(() => {
    if (jobDetails) fetchSubmittedExtras();
  }, [jobDetails]);

  /** Load schedule data for Quick Add validation */
  useEffect(() => {
    loadScheduleData();
  }, []);

  async function loadScheduleData() {
    try {
      let allData: any[] = [];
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
    }
  }

  async function fetchJobDetails(id: string) {
    setLoadingJob(true);
    try {
      const { data, error } = await supabase
        .from('jobs')
        .select('id, job_number, address, type, start_date')
        .eq('id', id)
        .single();
      if (error || !data) throw error || new Error('Job not found');
      setJobDetails(data);
    } catch (e) {
      console.error(e);
      setErrorJob('Failed to load job details.');
    } finally {
      setLoadingJob(false);
    }
  }

  /**
   * Build hierarchical catalog with numeric sort by `sort_order`
   * Table: extra_work_catalog (location, category, subcategory1, subcategory2, sor_code, description, unit, sort_order)
   */
  async function fetchExtraWorkCatalog() {
    try {
      const pageSize = 1000;
      let from = 0, to = pageSize - 1;
      let allRows: any[] = [];
      while (true) {
        const { data, error } = await supabase
          .from('extra_work_catalog')
          .select('*')
          .range(from, to);
        if (error) throw error;
        if (!data?.length) break;
        allRows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
        to   += pageSize;
      }

      // Build nested structure while tracking the MIN order for each node
      type CatLvl = Record<string, { order?: OrderArr; subcat1: Record<string, { order?: OrderArr; subcat2: Record<string, { order?: OrderArr; sorCodes: SORCode[] }> }> }>;
      const locMap: Record<string, { name: string; order?: OrderArr; categories: CatLvl }> = {};

      allRows.forEach(r => {
        const loc = (r.location || '').toString().trim();
        const cat = (r.category || '').toString().trim();
        const s1  = (r.subcategory1 ?? '').toString().trim();
        const s2  = (r.subcategory2 ?? '').toString().trim();
        const order = parseOrder(r.sort_order);

        if (!locMap[loc]) locMap[loc] = { name: loc, order: undefined, categories: {} };
        locMap[loc].order = minOrder(locMap[loc].order, order);

        if (!locMap[loc].categories[cat]) locMap[loc].categories[cat] = { order: undefined, subcat1: {} };
        locMap[loc].categories[cat].order = minOrder(locMap[loc].categories[cat].order, order);

        if (!locMap[loc].categories[cat].subcat1[s1]) locMap[loc].categories[cat].subcat1[s1] = { order: undefined, subcat2: {} };
        locMap[loc].categories[cat].subcat1[s1].order = minOrder(locMap[loc].categories[cat].subcat1[s1].order, order);

        if (!locMap[loc].categories[cat].subcat1[s1].subcat2[s2]) locMap[loc].categories[cat].subcat1[s1].subcat2[s2] = { order: undefined, sorCodes: [] };
        locMap[loc].categories[cat].subcat1[s1].subcat2[s2].order = minOrder(locMap[loc].categories[cat].subcat1[s1].subcat2[s2].order, order);

        const code: SORCode = {
          sor_code:   r.sor_code,
          description:r.description,
          unit:       r.unit,
          order,
        };
        locMap[loc].categories[cat].subcat1[s1].subcat2[s2].sorCodes.push(code);
      });

      // Materialize -> arrays with sorting
      const locs: LocationData[] = Object.entries(locMap).map(([key, bucket]) => ({
        id: key.toLowerCase().replace(/\s+/g,''),
        name: bucket.name,
        order: bucket.order,
        categories: Object.entries(bucket.categories).map(([catName,catBucket]) => ({
          name: catName,
          order: catBucket.order,
          subcategories1: Object.entries(catBucket.subcat1).map(([s1Name,s1Bucket]) => ({
            name: s1Name,
            order: s1Bucket.order,
            subcategories2: Object.entries(s1Bucket.subcat2).map(([s2Name,s2Bucket]) => ({
              name: s2Name,
              order: s2Bucket.order,
              sorCodes: s2Bucket.sorCodes
                .slice()
                .sort((a,b) => {
                  const c = cmpOrder(a.order, b.order);
                  return c !== 0 ? c : a.sor_code.localeCompare(b.sor_code);
                }),
            })),
          })),
        })),
      }));

      setLocations(locs);
    } catch (e) {
      console.error(e);
      toast.error('Failed to load extra works catalog.');
    }
  }

  async function fetchSubmittedExtras() {
    setLoadingExtras(true);
    try {
      const { data, error } = await supabase
        .from('extra_work_submissions')
        .select('id, sor_code, location, category, note, status')
        .eq('job_id', jobDetails!.id)
        .order('submitted_at', { ascending: false });
      if (error) throw error;
      setSubmittedExtras(data || []);
    } catch (e) {
      console.error(e);
      setErrorExtras('Failed to load submitted extras.');
    } finally {
      setLoadingExtras(false);
    }
  }

  /** Helpers to access current selection safely */
  const getSelectedLocationObj = () =>
    locations.find(l => l.id === selectedLocation) || null;

  const getSelectedCategoryObj = () => {
    const loc = getSelectedLocationObj();
    return loc?.categories.find(c => c.name === selectedCategory) || null;
  };

  const getSelectedSub1Obj = () => {
    const cat = getSelectedCategoryObj();
    return cat?.subcategories1.find(s1 => s1.name === selectedSubcategory1) || null;
  };

  /** Determine if steps should be skipped (no real options) */
  const shouldSkipSub1 = (cat: Category | null) =>
    !!cat && cat.subcategories1.length === 1 && cat.subcategories1[0].name === '';

  const shouldSkipSub2 = (sub1: Subcategory1 | null) =>
    !!sub1 && sub1.subcategories2.length === 1 && sub1.subcategories2[0].name === '';

  /** Wizard nav helpers */
  const handleNextStep = () => {
    if (activeStep < steps.length - 1) setActiveStep(s => s + 1);
  };

  /** NEW: smart previous that mirrors forward-skip logic and avoids blank steps */
  const handlePrevStep = () => {
    if (activeStep === 0) return;

    // Step indexes: 0..5 (Step1..Step6)
    switch (activeStep) {
      case 1: // From Step 2 -> Step 1
        setActiveStep(0);
        break;

      case 2: { // From Step 3 -> Step 2
        setActiveStep(1);
        break;
      }

      case 3: { // From Step 4 -> Step 3 OR Step 2 (if sub1 is skipped)
        const cat = getSelectedCategoryObj();
        if (shouldSkipSub1(cat)) {
          setSelectedSubcategory1(null);
          setSelectedSubcategory2(null);
          setActiveStep(1);
        } else {
          setActiveStep(2);
        }
        break;
      }

      case 4: { // From Step 5 (SOR) -> Step 4 OR Step 3 OR Step 2 (depending on structure)
        const cat = getSelectedCategoryObj();
        const sub1 = getSelectedSub1Obj();

        if (shouldSkipSub2(sub1)) {
          if (shouldSkipSub1(cat)) {
            setSelectedSubcategory2(null);
            setActiveStep(1);
          } else {
            setSelectedSubcategory2(null);
            setActiveStep(2);
          }
        } else {
          setActiveStep(3);
        }
        break;
      }

      case 5: { // From Step 6 -> Step 5
        setActiveStep(4);
        break;
      }

      default:
        setActiveStep(s => Math.max(0, s - 1));
        break;
    }
  };

  /** Build draftExtra from SOR selection */
  function selectSORCode(sor: SORCode) {
    if (!selectedLocation || !selectedCategory || selectedSubcategory1 == null || selectedSubcategory2 == null) return;
    const locName = locations.find(l => l.id === selectedLocation)!.name;
    setDraftExtra({
      location: locName,
      category: selectedCategory,
      subcategory1: selectedSubcategory1,
      subcategory2: selectedSubcategory2,
      sorCode: sor.sor_code,
      description: sor.description,
      unit: sor.unit,
      quantity: 0,
      notes: '',
      pictures: [],
    });
  }

  function updateDraft(fields: Partial<SelectedExtra>) {
    if (!draftExtra) return;
    setDraftExtra({ ...draftExtra, ...fields });
  }

  const isDraftValid = !!(draftExtra
    && draftExtra.quantity > 0
    && draftExtra.notes.trim() !== ''
    && draftExtra.pictures.length > 0);

  /** Quick Add helpers */
  function findScheduleRowExact(sorCode: string): any | undefined {
    return scheduleData.find(
      (row) => row.sor_code.trim().toLowerCase() === sorCode.trim().toLowerCase()
    );
  }

  const [sorCodeSuggestions, setSorCodeSuggestions] = useState<any[]>([]);
  const [showSorSuggestions, setShowSorSuggestions] = useState(false);

  function handleQuickAddSorCodeChange(rawCode: string) {
    setQuickAddForm(prev => ({ ...prev, sorCode: rawCode }));
    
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
  }

  function selectSorCodeSuggestion(sorCode: string) {
    setQuickAddForm(prev => ({ ...prev, sorCode }));
    setSorCodeSuggestions([]);
    setShowSorSuggestions(false);
  }

  const isQuickAddValid = !!(
    quickAddForm.sorCode &&
    findScheduleRowExact(quickAddForm.sorCode) &&
    quickAddForm.location.trim() &&
    quickAddForm.quantity > 0 &&
    quickAddForm.notes.trim()
  );

  /** Clipboard paste handler for Quick Add */
  const handleQuickAddPasteFromClipboard = async () => {
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find(type => type.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const file = new File([blob], `pasted-image-${Date.now()}.png`, { type: imageType });
          setQuickAddForm(prev => ({ ...prev, pictures: [...prev.pictures, file] }));
          toast.success('Image pasted from clipboard!');
          return;
        }
      }
      toast.error('No image found in clipboard');
    } catch (err) {
      console.error('Clipboard error:', err);
      toast.error('Could not access clipboard. Try copying the image again.');
    }
  };

  /** Clipboard paste handler for Draft Extra (Step 6) */
  const handleDraftPasteFromClipboard = async () => {
    if (!draftExtra) return;
    try {
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find(type => type.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const file = new File([blob], `pasted-image-${Date.now()}.png`, { type: imageType });
          setDraftExtra({
            ...draftExtra,
            pictures: [...draftExtra.pictures, file],
          });
          toast.success('Image pasted from clipboard!');
          return;
        }
      }
      toast.error('No image found in clipboard');
    } catch (err) {
      console.error('Clipboard error:', err);
      toast.error('Could not access clipboard. Try copying the image again.');
    }
  };

  async function handleQuickAddSubmit() {
    if (!jobDetails || !isQuickAddValid) return;
    
    const matched = findScheduleRowExact(quickAddForm.sorCode);
    if (!matched) {
      toast.error('Invalid SOR code');
      return;
    }

    setQuickAddSubmitting(true);
    const tid = toast.loading('Submitting extra…');
    
    try {
      const { data: auth } = await supabase.auth.getUser();
      const operativeId = auth?.user?.id;
      if (!operativeId) throw new Error('Not authenticated');

      const insertObj = {
        job_id: jobDetails.id,
        operative_id: operativeId,
        location: quickAddForm.location,
        category: matched.type_of_works || '',
        sor_code: quickAddForm.sorCode,
        description: matched.full_description || '',
        quantity: quickAddForm.quantity,
        unit: matched.unit || '',
        note: quickAddForm.notes.trim(),
        status: 'pending',
        submitted_at: new Date().toISOString(),
      };

      const { data: row, error } = await supabase
        .from('extra_work_submissions')
        .insert(insertObj)
        .select()
        .single();

      if (error || !row) throw error || new Error('Insert failed');

      // Upload pictures
      const year = new Date(jobDetails.start_date).getFullYear().toString();
      const month = String(new Date(jobDetails.start_date).getMonth() + 1).padStart(2, '0');
      for (let i = 0; i < quickAddForm.pictures.length; i++) {
        const file = quickAddForm.pictures[i];
        const ext = file.name.split('.').pop() || 'jpg';
        const path = `${year}/${month}/${jobDetails.type}/${jobDetails.id}/extra-work/${row.id}/before-${i+1}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from('job-images')
          .upload(path, file);
        if (uploadError) console.error('Upload error:', uploadError);

        const { error: attachError } = await supabase
          .from('extra_work_attachments')
          .insert({ submission_id: row.id, image_url: path });
        if (attachError) console.error('Attachment insert error:', attachError);
      }

      setSubmittedExtras(prev => [
        { id: row.id, sor_code: row.sor_code, location: row.location, category: row.category, note: row.note, status: row.status },
        ...prev
      ]);

      // Reset form
      setQuickAddForm({
        sorCode: '',
        location: '',
        quantity: 0,
        notes: '',
        pictures: [],
      });

      toast.success('Extra submitted!', { id: tid });
    } catch (e) {
      console.error(e);
      toast.error('Failed to submit extra.', { id: tid });
    } finally {
      setQuickAddSubmitting(false);
    }
  }

  /** Submit extra (unchanged logic) */
  async function handleSubmitExtra() {
    if (!jobDetails || !draftExtra) return;
    setIsSubmitting(true);
    const tid = toast.loading('Submitting extra…');
    try {
      const { data: auth } = await supabase.auth.getUser();
      const operativeId = auth?.user?.id;
      if (!operativeId) throw new Error('Not authenticated');

      const insertObj = {
        job_id:       jobDetails.id,
        operative_id: operativeId,
        location:     draftExtra.location,
        category:     draftExtra.category,
        sor_code:     draftExtra.sorCode,
        description:  draftExtra.description,
        quantity:     draftExtra.quantity,
        unit:         draftExtra.unit,
        note:         draftExtra.notes.trim(),
        status:       'pending',
        submitted_at: new Date().toISOString(),
      };

      const { data: row, error } = await supabase
        .from('extra_work_submissions')
        .insert(insertObj)
        .select()
        .single();

      if (error || !row) throw error || new Error('Insert failed');

      // upload pictures (same path logic)
      const year  = new Date(jobDetails.start_date).getFullYear().toString();
      const month = String(new Date(jobDetails.start_date).getMonth() + 1).padStart(2, '0');
      for (let i = 0; i < draftExtra.pictures.length; i++) {
        const file = draftExtra.pictures[i];
        const ext  = file.name.split('.').pop() || 'jpg';
        const path = `${year}/${month}/${jobDetails.type}/${jobDetails.id}/extra-work/${row.id}/before-${i+1}.${ext}`;

        // 1) upload to storage
        const { error: uploadError } = await supabase
          .storage
          .from('job-images')
          .upload(path, file);
        if (uploadError) console.error('Upload error:', uploadError);

        // 2) record attachment
        const { error: attachError } = await supabase
          .from('extra_work_attachments')
          .insert({ submission_id: row.id, image_url: path });
        if (attachError) console.error('Attachment insert error:', attachError);
      }

      setSubmittedExtras(prev => [
        { id: row.id, sor_code: row.sor_code, location: row.location, category: row.category, note: row.note, status: row.status },
        ...prev
      ]);

      // reset wizard
      setDraftExtra(null);
      setSelectedLocation(null);
      setSelectedCategory(null);
      setSelectedSubcategory1(null);
      setSelectedSubcategory2(null);
      setActiveStep(0);

      toast.success('Extra submitted!', { id: tid });
    } catch (e) {
      console.error(e);
      toast.error('Failed to submit extra.', { id: tid });
    } finally {
      setIsSubmitting(false);
    }
  }

  /** Quick Add Location dropdown options (14 locations) */
  const QUICK_ADD_LOCATIONS: string[] = [
    'GENERAL',
    'FRONT GARDEN',
    'REAR GARDEN',
    'HALLWAY',
    'KITCHEN',
    'BATHROOM',
    'WETROOM',
    'WC',
    'LIVING ROOM',
    'DINNING ROOM',
    'BEDROOM 1',
    'BEDROOM 2',
    'BEDROOM 3',
    'SNAG',
  ];

  /** Location tab order (sheet order) */
  const LOCATION_ORDER: string[] = [
    'GENERAL',
    'FRONT GARDEN',
    'REAR GARDEN',
    'HALLWAY',
    'KITCHEN',
    'BATHROOM',
    'WETROOM',
    'WC',
    'LIVING ROOM',
    'DINING ROOM',
    'BEDROOM 1',
    'BEDROOM 2',
    'BEDROOM 3',
  ];

  // 👇 Add this helper right after LOCATION_ORDER
const normalizeLocNameForOrder = (name: string) => {
  const up = name.toUpperCase().trim().replace(/\s+/g, ' ');
  // Treat "DINNING ROOM" as "DINING ROOM" so it sorts in the right slot
  return up === 'DINNING ROOM' ? 'DINING ROOM' : up;
};


const sortByLocationOrder = (a: LocationData, b: LocationData) => {
  const Aname = normalizeLocNameForOrder(a.name);
  const Bname = normalizeLocNameForOrder(b.name);
  const ia = LOCATION_ORDER.indexOf(Aname);
  const ib = LOCATION_ORDER.indexOf(Bname);
  const Ai = ia === -1 ? Number.POSITIVE_INFINITY : ia;
  const Bi = ib === -1 ? Number.POSITIVE_INFINITY : ib;
  if (Ai !== Bi) return Ai - Bi;
  // fallback by stored numeric order if provided, else alpha
  const c = cmpOrder(a.order, b.order);
  return c !== 0 ? c : Aname.localeCompare(Bname);
};


  /** ---------------------------
      Wizard Steps (restyled only) + NEW ORDERING
  ---------------------------- */
  const steps = [
    <div key="step1" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 1: Select Location</h2>
      {locations.length === 0 ? (
        <p className={`text-sm ${palette.subtle}`}>Loading locations…</p>
      ) : (
        <div className="flex flex-col space-y-2">
          {locations
            .slice()
            .sort(sortByLocationOrder)
            .map(loc => (
              <button
                key={loc.id}
                className={`p-4 rounded-lg border text-left transition-colors ${palette.border} ${palette.card} hover:bg-white/5`}
                onClick={() => {
                  setSelectedLocation(loc.id);
                  setSelectedCategory(null);
                  setSelectedSubcategory1(null);
                  setSelectedSubcategory2(null);
                  setDraftExtra(null);
                  handleNextStep();
                }}
              >
                <span className="font-medium">{loc.name}</span>
              </button>
            ))}
        </div>
      )}
    </div>,

    <div key="step2" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 2: Select Category</h2>
      {selectedLocation && (
        <p className={`text-sm ${palette.subtle}`}>
          {locations.find(l => l.id === selectedLocation)?.name}
        </p>
      )}
      <div className="flex flex-col space-y-2">
        {locations
          .find(l => l.id === selectedLocation)
          ?.categories.slice()
          .sort((a,b) => {
            const c = cmpOrder(a.order, b.order);
            return c !== 0 ? c : a.name.localeCompare(b.name);
          })
          .map(cat => (
            <button
              key={cat.name}
              className={`p-4 rounded-lg border text-left transition-colors ${palette.border} ${palette.card} hover:bg-white/5`}
              onClick={() => {
                setSelectedCategory(cat.name);
                setSelectedSubcategory1(null);
                setSelectedSubcategory2(null);
                setDraftExtra(null);

                // skip to SOR if no subcategories
                const onlyEmpty = cat.subcategories1.length === 1 && cat.subcategories1[0].name === '';
                if (onlyEmpty) {
                  setSelectedSubcategory1('');
                  setSelectedSubcategory2('');
                  setActiveStep(4);
                } else {
                  handleNextStep();
                }
              }}
            >
              <span className="font-medium">{cat.name}</span>
            </button>
          ))}
      </div>
    </div>,

    <div key="step3" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 3: Select Subcategory 1</h2>
      {selectedLocation && selectedCategory && (
        <p className={`text-sm ${palette.subtle}`}>
          {locations.find(l => l.id === selectedLocation)?.name} – {selectedCategory}
        </p>
      )}
      <div className="flex flex-col space-y-2">
        {locations
          .find(l => l.id === selectedLocation)
          ?.categories.find(c => c.name === selectedCategory)
          ?.subcategories1.slice()
          .sort((a,b) => {
            const c = cmpOrder(a.order, b.order);
            return c !== 0 ? c : a.name.localeCompare(b.name);
          })
          .map(sub1 => (
            <button
              key={sub1.name}
              className={`p-4 rounded-lg border text-left transition-colors ${palette.border} ${palette.card} hover:bg-white/5`}
              onClick={() => {
                setSelectedSubcategory1(sub1.name);
                setSelectedSubcategory2(null);
                setDraftExtra(null);

                const onlyEmpty = sub1.subcategories2.length === 1 && sub1.subcategories2[0].name === '';
                if (onlyEmpty) {
                  setSelectedSubcategory2('');
                  setActiveStep(4);
                } else {
                  handleNextStep();
                }
              }}
            >
              <span className="font-medium">{sub1.name}</span>
            </button>
          ))}
      </div>
    </div>,

    <div key="step4" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 4: Select Subcategory 2</h2>
      {selectedLocation && selectedCategory && selectedSubcategory1 && (
        <p className={`text-sm ${palette.subtle}`}>
          {locations.find(l => l.id === selectedLocation)?.name} – {selectedCategory} – {selectedSubcategory1}
        </p>
      )}
      <div className="flex flex-col space-y-2">
        {locations
          .find(l => l.id === selectedLocation)
          ?.categories.find(c => c.name === selectedCategory)
          ?.subcategories1.find(s1 => s1.name === selectedSubcategory1)
          ?.subcategories2.slice()
          .sort((a,b) => {
            const c = cmpOrder(a.order, b.order);
            return c !== 0 ? c : a.name.localeCompare(b.name);
          })
          .map(sub2 => (
            <button
              key={sub2.name}
              className={`p-4 rounded-lg border text-left transition-colors ${palette.border} ${palette.card} hover:bg-white/5`}
              onClick={() => {
                setSelectedSubcategory2(sub2.name);
                setDraftExtra(null);
                handleNextStep();
              }}
            >
              <span className="font-medium">{sub2.name}</span>
            </button>
          ))}
      </div>
    </div>,

    <div key="step5" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 5: Select Extra Work (SOR)</h2>
      {selectedLocation && selectedCategory && selectedSubcategory1 && selectedSubcategory2 && (
        <p className={`text-sm ${palette.subtle}`}>
          {locations.find(l => l.id === selectedLocation)?.name}
          {' – '}{selectedCategory}
          {' – '}{selectedSubcategory1}
          {' – '}{selectedSubcategory2}
        </p>
      )}
      <div className="space-y-3">
        {locations
          .find(l => l.id === selectedLocation)
          ?.categories.find(c => c.name === selectedCategory)
          ?.subcategories1.find(s1 => s1.name === selectedSubcategory1)
          ?.subcategories2.find(s2 => s2.name === selectedSubcategory2)
          ?.sorCodes.slice()
          .sort((a,b) => {
            const c = cmpOrder(a.order, b.order);
            return c !== 0 ? c : a.sor_code.localeCompare(b.sor_code);
          })
          .map(sor => (
            <div
              key={sor.sor_code}
              className={`flex items-center justify-between p-4 rounded-xl border ${palette.border} ${palette.card}`}
            >
              <div className="min-w-0 pr-4">
                <p className="font-medium">{sor.sor_code}</p>
                <p className={`text-sm ${palette.subtle} break-words`}>{sor.description}</p>
                <p className={`text-sm ${palette.subtle}`}>Unit: {sor.unit}</p>
              </div>
              <Button
                leftIcon={<Plus size={16} />}
                onClick={() => {
                  selectSORCode(sor);
                  handleNextStep();
                }}
              >
                Select
              </Button>
            </div>
          ))}
      </div>
    </div>,

    <div key="step6" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 6: Enter Extra Details</h2>
      {draftExtra && (
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="font-semibold break-words">
              {draftExtra.location} – {draftExtra.category} – {draftExtra.subcategory1} – {draftExtra.subcategory2} – {draftExtra.sorCode}
            </p>
            <p className={`text-sm ${palette.subtle} break-words`}>{draftExtra.description}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-sm font-medium">Quantity</label>
              <input
                type="number"
                min={1}
                step="any"
                value={draftExtra.quantity || ''}
                onChange={e => updateDraft({ quantity: parseFloat(e.target.value) || 0 })}
                className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent`}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium">Notes</label>
              <input
                type="text"
                value={draftExtra.notes}
                onChange={e => updateDraft({ notes: e.target.value })}
                className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent`}
                placeholder="Enter any notes..."
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="block text-sm font-medium">
              Pictures <span className={palette.subtle}>({draftExtra.pictures.length} selected)</span>
            </label>
            <div className="flex gap-2 flex-wrap">
              <Button variant="secondary" leftIcon={<Camera size={16} />} onClick={openUploadModal}>
                Add Pictures
              </Button>
              <button
                type="button"
                onClick={handleDraftPasteFromClipboard}
                className={`px-4 py-2 rounded-lg border-2 border-dashed ${palette.border} hover:border-white/50 hover:bg-white/5 transition flex items-center gap-2 text-sm whitespace-nowrap`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
                Paste from Clipboard
              </button>
            </div>
            {draftExtra.pictures.length > 0 && (
              <ul className="list-disc list-inside space-y-1 mt-2">
                {draftExtra.pictures.map((pic, i) => (
                  <li key={i} className="flex items-center justify-between text-sm">
                    <span className="truncate">{pic.name}</span>
                    <button
                      className="text-red-400 hover:text-red-300"
                      onClick={() =>
                        updateDraft({ pictures: draftExtra.pictures.filter((_, idx) => idx !== i) })
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>,
  ];

  /** ---------------------------
      Render (restyled containers)
  ---------------------------- */
  if (loadingJob) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <p>Loading job details…</p>
      </div>
    );
  }
  if (errorJob || !jobDetails) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <p className="text-red-500">{errorJob || 'Job not found.'}</p>
      </div>
    );
  }

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <Toaster position="top-right" />

      <section className="relative flex w-full flex-col gap-6 md:gap-8 px-6 py-10 lg:px-16 xl:px-24">
        {/* Page Header - matches UsersList header style */}
        <header className={`rounded-3xl p-6 ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}>
                  <Shield className="h-4 w-4" />
                  Send Extras
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Button variant="ghost" onClick={() => navigate(-1)} leftIcon={<ArrowLeft size={18} />}>
                  Go Back
                </Button>
                <div className={`${palette.subtle} text-sm`}>
                  Job: <span className="font-medium text-current">{jobDetails.job_number}</span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Job summary (card) */}
        <div className={`rounded-3xl border p-6 ${palette.border} ${palette.card}`}>
          <h2 className="text-xl font-semibold mb-4">Job Information</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <p className={`text-sm ${palette.subtle}`}>Job Number</p>
              <p className="font-medium">{jobDetails.job_number}</p>
            </div>
            <div>
              <p className={`text-sm ${palette.subtle}`}>Address</p>
              <p className="font-medium break-words">{jobDetails.address}</p>
            </div>
            <div>
              <p className={`text-sm ${palette.subtle}`}>Type</p>
              <p className="font-medium">{jobDetails.type}</p>
            </div>
          </div>
        </div>

        {/* Wizard (card) */}
        <div ref={wizardRef} className={`rounded-3xl border p-6 ${palette.border} ${palette.card}`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeStep}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {steps[activeStep]}
            </motion.div>
          </AnimatePresence>

          <div className="flex justify-between mt-6">
            <Button
              variant="ghost"
              onClick={handlePrevStep}
              disabled={activeStep === 0}
              leftIcon={<ChevronLeft size={16} />}
            >
              Previous
            </Button>
            {activeStep < steps.length - 1 ? (
              <Button
                variant="ghost"
                onClick={handleNextStep}
                rightIcon={<ChevronRight size={16} />}
              >
                Next
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={handleSubmitExtra}
                disabled={!isDraftValid || isSubmitting}
                leftIcon={!isSubmitting ? <Check size={16} /> : undefined}
              >
                {isSubmitting ? 'Submitting…' : 'Submit Extra'}
              </Button>
            )}
            </div>
            </div>

        {/* Quick Add Section */}
        <div className={`rounded-3xl border p-6 ${palette.border} ${palette.card}`}>
          <h2 className="text-xl font-semibold mb-4">Quick Add Extra</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2 relative">
              <label className="block text-sm font-medium">
                SOR Code <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={quickAddForm.sorCode}
                onChange={(e) => handleQuickAddSorCodeChange(e.target.value)}
                onFocus={() => {
                  if (quickAddForm.sorCode && sorCodeSuggestions.length > 0) {
                    setShowSorSuggestions(true);
                  }
                }}
                onBlur={() => {
                  setTimeout(() => setShowSorSuggestions(false), 200);
                }}
                className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent`}
                placeholder="Enter SOR code..."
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
                      <div className={`text-xs ${palette.subtle} truncate`}>{suggestion.short_description || suggestion.full_description}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium">
                Location <span className="text-red-400">*</span>
              </label>
              <CustomDropdown
                value={quickAddForm.location}
                onChange={(value) => setQuickAddForm(prev => ({ ...prev, location: value }))}
                options={QUICK_ADD_LOCATIONS}
                placeholder="Select location..."
                palette={palette}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium">
                Quantity <span className="text-red-400">*</span>
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={quickAddForm.quantity || ''}
                onChange={(e) => setQuickAddForm(prev => ({ ...prev, quantity: parseFloat(e.target.value) || 0 }))}
                className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent`}
                placeholder="Enter quantity..."
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium">
                Notes <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={quickAddForm.notes}
                onChange={(e) => setQuickAddForm(prev => ({ ...prev, notes: e.target.value }))}
                className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent`}
                placeholder="Enter notes..."
              />
            </div>
          </div>
          <div className="space-y-2 mt-4">
            <label className="block text-sm font-medium">
              Pictures <span className={palette.subtle}>({quickAddForm.pictures.length} selected)</span>
            </label>
            <div className="flex gap-2 flex-wrap">
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  setQuickAddForm(prev => ({ ...prev, pictures: [...prev.pictures, ...files] }));
                  e.target.value = '';
                }}
                className={`flex-1 min-w-[200px] px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent`}
              />
              <button
                type="button"
                onClick={handleQuickAddPasteFromClipboard}
                className={`px-4 py-3 rounded-lg border-2 border-dashed ${palette.border} hover:border-white/50 hover:bg-white/5 transition flex items-center gap-2 text-sm whitespace-nowrap`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                </svg>
                Paste
              </button>
            </div>
            {quickAddForm.pictures.length > 0 && (
              <ul className="list-disc list-inside space-y-1 mt-2">
                {quickAddForm.pictures.map((pic, i) => (
                  <li key={i} className="flex items-center justify-between text-sm">
                    <span className="truncate">{pic.name}</span>
                    <button
                      className="text-red-400 hover:text-red-300"
                      onClick={() =>
                        setQuickAddForm(prev => ({
                          ...prev,
                          pictures: prev.pictures.filter((_, idx) => idx !== i)
                        }))
                      }
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex justify-end mt-4">
            <Button
              variant="primary"
              onClick={handleQuickAddSubmit}
              disabled={!isQuickAddValid || quickAddSubmitting}
              leftIcon={!quickAddSubmitting ? <Check size={16} /> : undefined}
            >
              {quickAddSubmitting ? 'Submitting…' : 'Submit Extra'}
            </Button>
          </div>
        </div>

        {/* Submitted extras (table card) */}
        <div className={`rounded-3xl border p-6 ${palette.border} ${palette.card}`}>
          <h2 className="text-xl font-semibold mb-4">Submitted Extras</h2>
          {loadingExtras ? (
            <p>Loading…</p>
          ) : errorExtras ? (
            <p className="text-red-500">{errorExtras}</p>
          ) : submittedExtras.length === 0 ? (
            <p className={`text-sm ${palette.subtle}`}>No extras submitted yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border overflow-hidden mt-2">
              <table className="w-full">
                <thead>
                  <tr className={`border-b ${palette.border} ${palette.accent}`}>
                    <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">SOR</th>
                    <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Location</th>
                    <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Category</th>
                    <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Note</th>
                    <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {submittedExtras.map(ex => (
                    <tr key={ex.id} className={`border-b ${palette.border} hover:bg-white/5 transition-colors`}>
                      <td className="p-4 font-medium">{ex.sor_code}</td>
                      <td className={`p-4`}>{ex.location}</td>
                      <td className={`p-4`}>{ex.category}</td>
                      <td className={`p-4 ${palette.subtle}`}>{ex.note || '-'}</td>
                      <td className="p-4">
                        {['Approved','approved'].includes(ex.status) ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                            <Check size={14} className="mr-1" /> Approved
                          </span>
                        ) : ['Rejected','rejected'].includes(ex.status) ? (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-red-500/30 bg-red-500/15 text-red-400">
                            <Check size={14} className="mr-1 rotate-45" /> Rejected
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border border-amber-500/30 bg-amber-500/15 text-amber-400">
                            <Clock size={14} className="mr-1" /> Pending
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Image Upload Modal (matches UsersList EnhancedModal style) */}
      <EnhancedModal
        isOpen={showUploadModal}
        onClose={cancelUpload}
        title="Upload Image"
        palette={palette}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <input
            type="file"
            accept="image/*"
            multiple
            className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent`}
            onChange={e => {
              const files = Array.from(e.target.files || []);
              if (files.length > 0) {
                setSelectedImageFile(files[0]);
              }
            }}
          />
          {/* Paste from Clipboard button in modal */}
          <button
            type="button"
            onClick={async () => {
              try {
                const clipboardItems = await navigator.clipboard.read();
                for (const item of clipboardItems) {
                  const imageType = item.types.find(type => type.startsWith('image/'));
                  if (imageType) {
                    const blob = await item.getType(imageType);
                    const file = new File([blob], `pasted-image-${Date.now()}.png`, { type: imageType });
                    setSelectedImageFile(file);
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
          {/* Preview selected file */}
          {selectedImageFile && (
            <div className={`mt-4 p-4 rounded-lg border ${palette.border}`}>
              <p className="text-sm mb-2">Selected: {selectedImageFile.name}</p>
              <img 
                src={URL.createObjectURL(selectedImageFile)} 
                alt="Preview" 
                className="max-w-full max-h-48 rounded object-contain"
              />
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={cancelUpload} className="hover:bg-white/5">
              Cancel
            </Button>
            <Button onClick={confirmUpload} disabled={!selectedImageFile}>
              Upload
            </Button>
          </div>
        </div>
      </EnhancedModal>
    </div>
  );
}

export default ManagerExtraSubmit;