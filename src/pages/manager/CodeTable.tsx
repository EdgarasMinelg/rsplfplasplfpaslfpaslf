// src/pages/manager/CodeTable.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Plus, Edit2, Trash2, Shield, Database, TrendingUp, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

/* -----------------------------
   Types and Interfaces
----------------------------- */
interface SORCode {
  sor_code: string;
  short_description: string;
  unit: string;
  price: number;
  full_description: string;
  time: string;
  type_of_works: string;
  lithuanian_description: string;
}

interface CodeFormData {
  sor_code: string;
  short_description: string;
  unit: string;
  price: number;
  full_description: string;
  time: string;
  type_of_works: string;
  lithuanian_description: string;
}

/* -----------------------------
   Theme & Utilities (match UsersList)
----------------------------- */
const STYLE_ID = 'code-table-animations';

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
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme'],
    });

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
   Helper: Pagination
----------------------------- */
function getPaginationRange(currentPage: number, totalPages: number): (number | string)[] {
  const delta = 1;
  const range: (number | string)[] = [];
  range.push(1);

  const left = Math.max(2, currentPage - delta);
  const right = Math.min(totalPages - 1, currentPage + delta);

  if (left > 2) range.push('...');
  for (let i = left; i <= right; i++) range.push(i);
  if (right < totalPages - 1) range.push('...');
  if (totalPages > 1) range.push(totalPages);

  return range;
}

/* -----------------------------
   Shared UI: Stats Card (palette)
----------------------------- */
function StatsCard({
  title,
  value,
  icon,
  trend,
  onClick,
  className = '',
  palette,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  trend?: string;
  onClick?: () => void;
  className?: string;
  palette: any;
}) {
  return (
    <div
      onClick={onClick}
      className={`rounded-3xl border p-6 cursor-pointer transition hover:shadow-xl ${palette.border} ${palette.card} ${className}`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className={`text-sm mb-2 ${palette.subtle}`}>{title}</p>
          <h3 className="text-3xl font-bold">{value}</h3>
          {trend && (
            <div className="flex items-center space-x-1">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <p className="text-emerald-400 text-sm">{trend}</p>
            </div>
          )}
        </div>
        <div className="p-3 rounded-xl bg-white/5">{icon}</div>
      </div>
    </div>
  );
}

/* -----------------------------
   Enhanced Modal (palette)
----------------------------- */
function EnhancedModal({
  isOpen,
  onClose,
  title,
  children,
  palette,
  maxW = 'max-w-4xl',
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  palette: any;
  maxW?: string;
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4">
      {/* Solid background panel for the modal content */}
      <div className={`rounded-3xl w-full ${maxW} max-h-[90vh] overflow-y-auto border ${palette.border} ${palette.modalCard}`}>
        <div className={`flex items-center justify-between p-6 border-b ${palette.border}`}>
          <h2 className="text-xl font-bold">{title}</h2>
          <button onClick={onClose} className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}>
            <X size={20} />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

/* -----------------------------
   Form Inputs (palette)
----------------------------- */
function FormInput({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  required = false,
  multiline = false,
  palette,
}: {
  label: string;
  type?: string;
  value: string | number;
  onChange: (value: string | number) => void;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
  palette: any;
}) {
  const base =
    `w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`;
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      {multiline ? (
        <textarea
          rows={4}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          className={`${base} resize-none`}
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(type === 'number' ? (parseFloat(e.target.value) || 0) : e.target.value)}
          placeholder={placeholder}
          required={required}
          step={type === 'number' ? '0.01' : undefined}
          className={base}
        />
      )}
    </div>
  );
}

/* -----------------------------
   SOR Code Card (palette)
----------------------------- */
function SORCodeCard({
  code,
  onEdit,
  onDelete,
  palette,
}: {
  code: SORCode;
  onEdit: () => void;
  onDelete: () => void;
  palette: any;
}) {
  return (
    <div className={`rounded-2xl p-6 border transition hover:shadow-lg group ${palette.border} ${palette.card}`}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className="p-3 rounded-xl bg-white/5 flex-shrink-0">
            <Database className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold truncate mb-1">{code.sor_code}</h3>
            <p className={`text-sm break-words mb-2 ${palette.subtle}`}>{code.short_description}</p>
            <div className={`flex items-center space-x-4 text-xs ${palette.subtle}`}>
              <span>Unit: {code.unit}</span>
              <span>Time: {code.time}min</span>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Price</span>
          <span className="text-emerald-400 text-sm font-bold">£{Number(code.price || 0).toFixed(2)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Type of Works</span>
          <span className="px-3 py-1 rounded-full text-xs border bg-white/5 truncate max-w-[180px]">
            {code.type_of_works}
          </span>
        </div>

        {code.full_description && (
          <div className="space-y-1">
            <span className={`text-sm ${palette.subtle}`}>Description</span>
            <p className="text-sm bg-white/5 rounded-lg p-3 line-clamp-3">{code.full_description}</p>
          </div>
        )}
      </div>

      <div className={`flex space-x-2 pt-4 border-t ${palette.border}`}>
        <Button
          variant="ghost"
          size="sm"
          onClick={onEdit}
          className="flex-1 hover:bg-white/5"
          leftIcon={<Edit2 size={16} />}
        >
          Edit
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDelete}
          className="flex-1 text-red-400 hover:text-red-300 hover:bg-red-500/10"
          leftIcon={<Trash2 size={16} />}
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

/* -----------------------------
   Constants & Empty Form
----------------------------- */
const emptyFormData: CodeFormData = {
  sor_code: '',
  short_description: '',
  unit: '',
  price: 0,
  full_description: '',
  time: '',
  type_of_works: '',
  lithuanian_description: '',
};

/* -----------------------------
   Main Component
----------------------------- */
export function CodeTable() {
  const [theme] = useThemeSync();
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  // Palette (match UsersList) + solid modal background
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
            // NEW: solid background just for modals
            modalCard: 'bg-black',
          }
        : {
            text: 'text-neutral-950',
            subtle: 'text-neutral-600',
            border: 'border-neutral-200/80',
            card: 'bg-neutral-100/80',
            accent: 'bg-neutral-100',
            glow: 'rgba(17,17,17,0.08)',
            // Light theme modal stays solid white
            modalCard: 'bg-white',
          },
    [theme]
  );

  // Mount animations CSS once (match UsersList)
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
    return () => {
      style.remove();
    };
  }, []);

  // Reveal on view (match UsersList)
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

  // State management
  const [codes, setCodes] = useState<SORCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Modals (only Cards view kept)
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Selected code for editing/deletion
  const [selectedCode, setSelectedCode] = useState<SORCode | null>(null);
  const [formData, setFormData] = useState<CodeFormData>(emptyFormData);

  const rowsPerPage = 12;

  // Lifecycle
  useEffect(() => {
    fetchCodes();
    const cleanup = setupRealtimeSubscription();
    return () => {
      supabase.removeAllChannels();
      cleanup?.();
    };
  }, []);

  const setupRealtimeSubscription = () => {
    const channel = supabase
      .channel('schedule_long_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule_long' }, () => {
        fetchCodes();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  // Data Fetching
  const fetchCodes = async () => {
    try {
      setLoading(true);
      let allData: SORCode[] = [];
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

        allData = [...allData, ...(data as SORCode[])];
        start += chunkSize;

        if (data.length < chunkSize) break;
      }

      setCodes(allData);
    } catch (err) {
      console.error('Error fetching codes:', err);
      toast.error('Failed to fetch SOR codes');
    } finally {
      setLoading(false);
    }
  };

  // CRUD
  const handleAddCode = async () => {
    try {
      const { error } = await supabase.from('schedule_long').insert([formData]);
      if (error) throw error;

      toast.success('SOR code added successfully');
      setShowAddModal(false);
      setFormData(emptyFormData);
      fetchCodes();
    } catch (err) {
      console.error('Error adding code:', err);
      toast.error('Failed to add SOR code');
    }
  };

  const handleEditCode = async () => {
    if (!selectedCode) return;
    try {
      const { error } = await supabase
        .from('schedule_long')
        .update({
          short_description: formData.short_description,
          unit: formData.unit,
          price: formData.price,
          full_description: formData.full_description,
          time: formData.time,
          type_of_works: formData.type_of_works,
          lithuanian_description: formData.lithuanian_description,
        })
        .eq('sor_code', selectedCode.sor_code);

      if (error) throw error;

      toast.success('SOR code updated successfully');
      setShowEditModal(false);
      setSelectedCode(null);
      setFormData(emptyFormData);
      fetchCodes();
    } catch (err) {
      console.error('Error updating code:', err);
      toast.error('Failed to update SOR code');
    }
  };

  const handleDeleteCode = async () => {
    if (!selectedCode) return;
    try {
      const { error } = await supabase.from('schedule_long').delete().eq('sor_code', selectedCode.sor_code);
      if (error) throw error;

      toast.success('SOR code deleted successfully');
      setShowDeleteModal(false);
      setSelectedCode(null);
      fetchCodes();
    } catch (err) {
      console.error('Error deleting code:', err);
      toast.error('Failed to delete SOR code');
    }
  };

  // Modal Handlers
  const openAddModal = () => {
    setFormData(emptyFormData);
    setShowAddModal(true);
  };

  const openEditModal = (code: SORCode) => {
    setSelectedCode(code);
    setFormData(code);
    setShowEditModal(true);
  };

  const openDeleteModal = (code: SORCode) => {
    setSelectedCode(code);
    setShowDeleteModal(true);
  };

  // Filtering & Pagination
  const filteredCodes = codes.filter((code) => {
    const lowerSearch = searchTerm.trim().toLowerCase();
    const sorCode = (code.sor_code || '').trim().toLowerCase();
    const shortDesc = (code.short_description || '').trim().toLowerCase();
    const typeOfWorks = (code.type_of_works || '').trim().toLowerCase();

    return sorCode.includes(lowerSearch) || shortDesc.includes(lowerSearch) || typeOfWorks.includes(lowerSearch);
  });

  const totalPages = Math.ceil(filteredCodes.length / rowsPerPage);
  const paginatedCodes = filteredCodes.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  // Stats
  const totalCodes = codes.length;

  // Loading
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className={`${palette.subtle}`}>Loading SOR codes...</p>
        </div>
      </div>
    );
  }

  // Render
  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <section
        ref={sectionRef}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? 'motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]' : 'opacity-0'
        }`}
      >
        {/* Page Header */}
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}
                >
                  <Shield className="h-4 w-4" />
                  SOR Code Management
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Stats Overview (only Total Codes) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 -mt-2">
          <StatsCard
            title="Total Codes"
            value={totalCodes.toString()}
            icon={<Database className="h-6 w-6" />}
            palette={palette}
          />
        </div>

        {/* Main Section */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          {/* Controls */}
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Database className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">SOR Code Database</h2>
            </div>

            <div className="flex items-center space-x-4 w-full lg:w-auto">
              <div className="relative w-full lg:w-80">
                <Search className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`} size={18} />
                <input
                  type="text"
                  placeholder="Search codes..."
                  className={`pl-10 pr-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent w-full text-current placeholder-white/60 dark:placeholder-white/60`}
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
              </div>

              <Button variant="primary" onClick={openAddModal} leftIcon={<Plus size={18} />} className="w-auto">
                Add New Code
              </Button>
            </div>
          </div>

          {/* Cards View ONLY */}
          <div className="p-0">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {paginatedCodes.map((code) => (
                <SORCodeCard
                  key={code.sor_code}
                  code={code}
                  onEdit={() => openEditModal(code)}
                  onDelete={() => openDeleteModal(code)}
                  palette={palette}
                />
              ))}
            </div>

            {/* Empty State */}
            {paginatedCodes.length === 0 && (
              <div className="text-center py-12">
                <Database className="h-16 w-16 mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">No codes found</h3>
                <p className={`${palette.subtle} mb-6`}>
                  {searchTerm ? 'Try adjusting your search terms' : 'Get started by adding your first SOR code'}
                </p>
                {!searchTerm && (
                  <Button variant="primary" onClick={openAddModal} leftIcon={<Plus size={18} />}>
                    Add First Code
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className={`flex justify-center space-x-2 pt-6 mt-6 border-t ${palette.border}`}>
              {getPaginationRange(currentPage, totalPages).map((page, idx) => {
                if (page === '...') {
                  return (
                    <span key={`ellipsis-${idx}`} className={`px-2 flex items-center ${palette.subtle}`}>
                      ...
                    </span>
                  );
                }
                const pageNum = page as number;
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`px-4 py-2 rounded-lg transition-colors border ${palette.border} ${
                      currentPage === pageNum ? 'bg-white/10' : 'hover:bg-white/5'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Add/Edit Modal */}
      <EnhancedModal
        isOpen={showAddModal || showEditModal}
        onClose={() => {
          setShowAddModal(false);
          setShowEditModal(false);
          setSelectedCode(null);
          setFormData(emptyFormData);
        }}
        title={showEditModal ? 'Edit SOR Code' : 'Add New SOR Code'}
        palette={palette}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormInput
              label="SOR Code"
              value={formData.sor_code}
              onChange={(value) => setFormData({ ...formData, sor_code: value as string })}
              placeholder="Enter SOR code"
              required
              palette={palette}
            />

            <FormInput
              label="Short Description"
              value={formData.short_description}
              onChange={(value) => setFormData({ ...formData, short_description: value as string })}
              placeholder="Brief description"
              required
              palette={palette}
            />

            <FormInput
              label="Unit"
              value={formData.unit}
              onChange={(value) => setFormData({ ...formData, unit: value as string })}
              placeholder="e.g., m², nr, m"
              required
              palette={palette}
            />

            <FormInput
              label="Price (£)"
              type="number"
              value={formData.price}
              onChange={(value) => setFormData({ ...formData, price: value as number })}
              placeholder="0.00"
              required
              palette={palette}
            />

            <FormInput
              label="Time (minutes)"
              value={formData.time}
              onChange={(value) => setFormData({ ...formData, time: value as string })}
              placeholder="Duration in minutes"
              required
              palette={palette}
            />

            <FormInput
              label="Type of Works"
              value={formData.type_of_works}
              onChange={(value) => setFormData({ ...formData, type_of_works: value as string })}
              placeholder="Category of work"
              required
              palette={palette}
            />
          </div>

          <FormInput
            label="Full Description"
            value={formData.full_description}
            onChange={(value) => setFormData({ ...formData, full_description: value as string })}
            placeholder="Detailed description of the work"
            multiline
            palette={palette}
          />

          <FormInput
            label="Lithuanian Description"
            value={formData.lithuanian_description}
            onChange={(value) => setFormData({ ...formData, lithuanian_description: value as string })}
            placeholder="Lithuanian translation"
            multiline
            palette={palette}
          />

          <div className="flex justify-end space-x-3 pt-6">
            <Button
              variant="ghost"
              onClick={() => {
                setShowAddModal(false);
                setShowEditModal(false);
                setSelectedCode(null);
                setFormData(emptyFormData);
              }}
              className="hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button variant="primary" onClick={showEditModal ? handleEditCode : handleAddCode}>
              {showEditModal ? 'Save Changes' : 'Add Code'}
            </Button>
          </div>
        </div>
      </EnhancedModal>

      {/* Delete Confirmation Modal */}
      <EnhancedModal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false);
          setSelectedCode(null);
        }}
        title="Confirm Deletion"
        palette={palette}
        maxW="max-w-xl"
      >
        <div className="space-y-4">
          <div className="flex items-start space-x-3 text-amber-400">
            <Trash2 className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium mb-2">Are you sure you want to delete this SOR code?</p>
              <p className={`${palette.subtle} text-sm`}>
                This action cannot be undone. The code "{selectedCode?.sor_code}" will be permanently removed.
              </p>
            </div>
          </div>

          {selectedCode && (
            <div className={`rounded-lg p-4 border ${palette.border} ${palette.card}`}>
              <h4 className="font-medium mb-2">Code Details:</h4>
              <div className="space-y-1 text-sm">
                <p>
                  <span className={`${palette.subtle}`}>Code:</span> {selectedCode.sor_code}
                </p>
                <p>
                  <span className={`${palette.subtle}`}>Description:</span> {selectedCode.short_description}
                </p>
                <p>
                  <span className={`${palette.subtle}`}>Price:</span> £{Number(selectedCode.price || 0).toFixed(2)}
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end space-x-3 pt-4">
            <Button
              variant="ghost"
              onClick={() => {
                setShowDeleteModal(false);
                setSelectedCode(null);
              }}
              className="hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleDeleteCode}
              className="bg-red-600 hover:bg-red-700"
              leftIcon={<Trash2 size={16} />}
            >
              Delete Code
            </Button>
          </div>
        </div>
      </EnhancedModal>
    </div>
  );
}

export default CodeTable;
