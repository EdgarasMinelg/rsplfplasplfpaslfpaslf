// src/pages/operative/JobExtras.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Camera,
  Check,
  Clock,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { toast, Toaster } from 'react-hot-toast';

/** ─────────────── Types ─────────────── */
interface Job {
  id: string;
  job_number: string;
  address: string;
  type: string;
  start_date: string;
}

/** Order helpers (same as Manager page) */
type OrderArr = number[];

function parseOrder(input?: string | null): OrderArr {
  if (!input) return [Number.POSITIVE_INFINITY];
  const clean = String(input).trim();
  if (!clean) return [Number.POSITIVE_INFINITY];
  return clean
    .split('.')
    .map(s => {
      const n = Number(s.replace(/[^\d\-]/g, ''));
      return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY;
    });
}

function cmpOrder(a?: OrderArr, b?: OrderArr): number {
  const A = a && a.length ? a : [Number.POSITIVE_INFINITY];
  const B = b && b.length ? b : [Number.POSITIVE_INFINITY];
  const len = Math.max(A.length, B.length);
  for (let i = 0; i < len; i++) {
    const ai = i < A.length ? A[i] : 0;
    const bi = i < B.length ? B[i] : 0;
    if (ai < bi) return -1;
    if (ai > bi) return 1;
  }
  return 0;
}

function minOrder(current: OrderArr | undefined, candidate: OrderArr): OrderArr {
  if (!current) return candidate;
  return cmpOrder(candidate, current) < 0 ? candidate : current;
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

/** ─────────────── Component ─────────────── */
export function JobExtras() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate  = useNavigate();
  const wizardRef = useRef<HTMLDivElement>(null);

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

  /** File picker ref */
  const fileInputRef = useRef<HTMLInputElement|null>(null);

  /** Trigger the native file picker menu (camera/gallery etc.) */
  const handleAddPictures = () => {
    // Clear input before opening to release memory and allow same file selection
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    fileInputRef.current?.click();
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

  /** Build hierarchical catalog with numeric sort by `sort_order` */
  async function fetchExtraWorkCatalog() {
    try {
      const pageSize = 1000;
      let from = 0, to = pageSize - 1, allRows: any[] = [];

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

      // Track minimal order at each node
      type CatLvl = Record<string, {
        order?: OrderArr;
        subcat1: Record<string, {
          order?: OrderArr;
          subcat2: Record<string, {
            order?: OrderArr;
            sorCodes: SORCode[];
          }>
        }>
      }>;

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
          sor_code: r.sor_code,
          description: r.description,
          unit: r.unit,
          order,
        };
        locMap[loc].categories[cat].subcat1[s1].subcat2[s2].sorCodes.push(code);
      });

      // Materialize arrays with sorted order
      const locs: LocationData[] = Object.entries(locMap).map(([key, bucket]) => ({
        id: key.toLowerCase().replace(/\s+/g,''),
        name: bucket.name,
        order: bucket.order,
        categories: Object.entries(bucket.categories).map(([catName, catBucket]) => ({
          name: catName,
          order: catBucket.order,
          subcategories1: Object.entries(catBucket.subcat1).map(([s1Name, s1Bucket]) => ({
            name: s1Name,
            order: s1Bucket.order,
            subcategories2: Object.entries(s1Bucket.subcat2).map(([s2Name, s2Bucket]) => ({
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

  /** Helpers to access current selection safely (for smart Previous) */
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

  /** Wizard nav */
  const handleNextStep = () => activeStep < steps.length - 1 && setActiveStep(s => s + 1);

  /** Smart Previous — mirrors Manager page behavior and skips blank subcategory steps */
  const handlePrevStep = () => {
    if (activeStep === 0) return;

    switch (activeStep) {
      case 1: // From Step 2 -> Step 1
        setActiveStep(0);
        break;

      case 2: // From Step 3 -> Step 2
        setActiveStep(1);
        break;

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

      case 4: { // From Step 5 -> Step 4 OR Step 3 OR Step 2 (depending on structure)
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

      case 5: // From Step 6 -> Step 5
        setActiveStep(4);
        break;

      default:
        setActiveStep(s => Math.max(0, s - 1));
        break;
    }
  };

  /** Build draftExtra */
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

  const isDraftValid = Boolean(
    draftExtra &&
    draftExtra.quantity > 0 &&
    draftExtra.notes.trim() !== '' &&
    draftExtra.pictures.length > 0
  );

  /** Submit extra */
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

      const { data: row, error: insertError } = await supabase
        .from('extra_work_submissions')
        .insert(insertObj)
        .select()
        .single();
      if (insertError || !row) throw insertError || new Error('Insert failed');

      const year  = new Date(jobDetails.start_date).getFullYear().toString();
      const month = String(new Date(jobDetails.start_date).getMonth()+1).padStart(2,'0');

      for (let i = 0; i < draftExtra.pictures.length; i++) {
        const file = draftExtra.pictures[i];
        const ext  = file.name.split('.').pop() || 'jpg';
        const path = `${year}/${month}/${jobDetails.type}/${jobDetails.id}/extra-work/${row.id}/before-${i+1}.${ext}`;

        try {
          const { error: storageError } = await supabase
            .storage
            .from('job-images')
            .upload(path, file);
          if (storageError) console.error(storageError);
        } catch {}

        try {
          const { error: attachError } = await supabase
            .from('extra_work_attachments')
            .insert({ submission_id: row.id, image_url: path });
          if (attachError) console.error(attachError);
        } catch {}
      }

      setSubmittedExtras(prev => [
        { id: row.id, sor_code: row.sor_code, location: row.location, category: row.category, note: row.note, status: row.status },
        ...prev
      ]);

      setDraftExtra(null);
      setSelectedLocation(null);
      setSelectedCategory(null);
      setSelectedSubcategory1(null);
      setSelectedSubcategory2(null);
      setActiveStep(0);

      // Clear file input after successful submission to free memory
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      toast.success('Extra submitted!', { id: tid });
    } catch (e) {
      console.error(e);
      toast.error('Failed to submit extra.', { id: tid });
    } finally {
      setIsSubmitting(false);
    }
  }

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

  /** Treat "DINNING ROOM" as "DINING ROOM" so it sorts between Living Room & Bedroom 1 */
  const normalizeLocNameForOrder = (name: string) => {
    const up = name.toUpperCase().trim().replace(/\s+/g, ' ');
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
    const c = cmpOrder(a.order, b.order);
    return c !== 0 ? c : Aname.localeCompare(Bname);
  };

  /** Six Wizard Steps */
  const steps = [
    <div key="step1" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 1: Select Location</h2>
      {locations.length === 0 ? (
        <p className="text-sm text-muted-foreground">Loading locations…</p>
      ) : (
        <div className="flex flex-col space-y-2">
          {locations
            .slice()
            .sort(sortByLocationOrder)
            .map(loc => (
              <button
                key={loc.id}
                className={`p-4 rounded-lg border ${
                  selectedLocation === loc.id
                    ? 'border-primary bg-primary/10'
                    : 'border-border hover:border-primary/50'
                }`}
                onClick={() => {
                  setSelectedLocation(loc.id);
                  setSelectedCategory(null);
                  setSelectedSubcategory1(null);
                  setSelectedSubcategory2(null);
                  setDraftExtra(null);
                  handleNextStep();
                }}
              >
                {loc.name}
              </button>
            ))}
        </div>
      )}
    </div>,

    <div key="step2" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 2: Select Category</h2>
      {selectedLocation && (
        <p className="text-sm text-muted-foreground">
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
              className={`p-4 rounded-lg border ${
                selectedCategory === cat.name
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-primary/50'
              }`}
              onClick={() => {
                setSelectedCategory(cat.name);
                setSelectedSubcategory1(null);
                setSelectedSubcategory2(null);
                setDraftExtra(null);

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
              {cat.name}
            </button>
          ))}
      </div>
    </div>,

    <div key="step3" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 3: Select Subcategory 1</h2>
      {selectedLocation && selectedCategory && (
        <p className="text-sm text-muted-foreground">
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
              className={`p-4 rounded-lg border ${
                selectedSubcategory1 === sub1.name
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-primary/50'
              }`}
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
              {sub1.name}
            </button>
          ))}
      </div>
    </div>,

    <div key="step4" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 4: Select Subcategory 2</h2>
      {selectedLocation && selectedCategory && selectedSubcategory1 && (
        <p className="text-sm text-muted-foreground">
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
              className={`p-4 rounded-lg border ${
                selectedSubcategory2 === sub2.name
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:border-primary/50'
              }`}
              onClick={() => {
                setSelectedSubcategory2(sub2.name);
                setDraftExtra(null);
                handleNextStep();
              }}
            >
              {sub2.name}
            </button>
          ))}
      </div>
    </div>,

    <div key="step5" className="space-y-4">
      <h2 className="text-xl font-semibold">Step 5: Select Extra Work (SOR)</h2>
      {selectedLocation && selectedCategory && selectedSubcategory1 && selectedSubcategory2 && (
        <p className="text-sm text-muted-foreground">
          {locations.find(l => l.id === selectedLocation)?.name} – {selectedCategory} – {selectedSubcategory1} – {selectedSubcategory2}
        </p>
      )}
      <div className="space-y-4">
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
              className="flex items-center justify-between p-4 rounded-lg bg-muted/30"
            >
              <div>
                <p className="font-medium">{sor.sor_code}</p>
                <p className="text-sm text-muted-foreground">{sor.description}</p>
                <p className="text-sm text-muted-foreground">Unit: {sor.unit}</p>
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
          <div className="space-y-2">
            <p>
              <strong>
                {draftExtra.location} – {draftExtra.category} – {draftExtra.subcategory1} – {draftExtra.subcategory2} – {draftExtra.sorCode}
              </strong>
            </p>
            <p className="text-sm text-muted-foreground">{draftExtra.description}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-sm">Quantity</label>
              <input
                type="number"
                min={1}
                step="any"
                value={draftExtra.quantity || ''}
                onChange={e => updateDraft({ quantity: parseFloat(e.target.value) || 0 })}
                className="input"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm">Notes</label>
              <input
                type="text"
                value={draftExtra.notes}
                onChange={e => updateDraft({ notes: e.target.value })}
                className="input"
                placeholder="Enter any notes..."
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="block text-sm">
              Pictures ({draftExtra.pictures.length} selected)
            </label>
            <Button variant="secondary" leftIcon={<Camera size={16} />} onClick={handleAddPictures}>
              Add Pictures
            </Button>
            {/* Hidden input without “capture” attribute */}
<input
  ref={el => (fileInputRef.current = el)}
  type="file"
  accept="image/*"
  multiple
  style={{ display: 'none' }}
onChange={e => {
  const files = e.target.files;
  if (draftExtra && files && files.length > 0) {
    const newPictures = Array.from(files);
    setDraftExtra({
      ...draftExtra,
      pictures: [...draftExtra.pictures, ...newPictures],
    });
  }
}}
            />
            {draftExtra.pictures.length > 0 && (
              <ul className="list-disc list-inside space-y-1 mt-2">
                {draftExtra.pictures.map((pic, i) => (
                  <li key={i} className="flex items-center justify-between text-sm">
                    {pic.name}
                    <button
                      className="text-red-500 hover:text-red-300"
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

  if (loadingJob)             return <p className="text-center mt-8">Loading job details…</p>;
  if (errorJob || !jobDetails) return <p className="text-center text-red-500 mt-8">{errorJob || 'Job not found.'}</p>;

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6 px-4 sm:px-0">
      <Toaster position="top-right" />

      {/* Header */}
      <div className="flex items-center space-x-4">
        <Button variant="ghost" onClick={() => navigate(-1)} leftIcon={<ArrowLeft size={20} />}>
          Go Back
        </Button>
        <h1 className="text-2xl font-bold">Send Extras</h1>
      </div>

      {/* Job summary */}
      <div className="bg-card border border-primary/50 rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-semibold">Job Information</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Job Number</p>
            <p className="font-medium">{jobDetails.job_number}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Address</p>
            <p className="font-medium break-words">{jobDetails.address}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Type</p>
            <p className="font-medium">{jobDetails.type}</p>
          </div>
        </div>
      </div>

      {/* Wizard */}
      <div ref={wizardRef} className="bg-card border border-border rounded-lg p-6">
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
          <Button variant="ghost" onClick={handlePrevStep} disabled={activeStep === 0} leftIcon={<ChevronLeft size={16} />}>
            Previous
          </Button>
          {activeStep < steps.length - 1 ? (
            <Button variant="ghost" onClick={handleNextStep} rightIcon={<ChevronRight size={16} />}>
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

      {/* Submitted extras — Mobile friendly cards */}
      <div className="bg-card border border-border rounded-lg p-6 space-y-4">
        <h2 className="text-xl font-semibold">Submitted Extras</h2>
        {loadingExtras ? (
          <p>Loading…</p>
        ) : errorExtras ? (
          <p className="text-red-500">{errorExtras}</p>
        ) : submittedExtras.length === 0 ? (
          <p className="text-sm text-muted-foreground">No extras submitted yet.</p>
        ) : (
          <div className="space-y-3">
            {submittedExtras.map(ex => {
              const statusPill =
                ['Approved','approved'].includes(ex.status) ? (
                  <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-green-500/15 text-green-600">
                    <Check size={14} className="mr-1" /> Approved
                  </span>
                ) : ['Rejected','rejected'].includes(ex.status) ? (
                  <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-red-500/15 text-red-600">
                    <Check size={14} className="mr-1 rotate-45" /> Rejected
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-yellow-500/15 text-yellow-600">
                    <Clock size={14} className="mr-1" /> Pending
                  </span>
                );

              return (
                <div key={ex.id} className="rounded-lg border border-border p-4">
                  <div className="flex items-center justify-between">
                    <div className="font-semibold">{ex.sor_code}</div>
                    {statusPill}
                  </div>
                  <div className="mt-2 text-sm">
                    <div><span className="font-medium">Loc:</span> {ex.location}</div>
                    <div><span className="font-medium">Category:</span> {ex.category}</div>
                    <div className="mt-1 break-words">
                      <span className="font-medium">Note:</span> {ex.note || '-'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default JobExtras;
