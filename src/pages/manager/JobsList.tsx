// src/pages/manager/JobsList.tsx
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Plus,
  MapPin,
  Users,
  TrendingUp,
  Clock,
  CheckCircle,
  AlertTriangle,
  Building2,
  Shield,
  Eye,
  SortAsc,
  SortDesc,
  X,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { supabase } from '../../lib/supabase';
import type { Database } from '../../lib/database.types';

/* -----------------------------
   Theme & Utilities (match UsersList / ManagerHome)
----------------------------- */
const STYLE_ID = 'manager-jobs-animations';

const getRootTheme = () => {
  if (typeof document === 'undefined') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  const root = document.documentElement;
  if (root.classList.contains('dark')) return 'dark';
  // @ts-ignore
  if (root.getAttribute('data-theme') === 'dark' || root?.dataset?.theme === 'dark') return 'dark';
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
   Types
----------------------------- */
type Job = Database['public']['Tables']['jobs']['Row'] & {
  team_name?: string; // derived from jobs.all_teams
};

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
      <div className={`rounded-3xl w-full max-w-md border ${palette.border} ${palette.card}`}>
        <div className={`flex items-center justify-between p-6 border-b ${palette.border}`}>
          <h2 className="text-xl font-bold">{title}</h2>
          <button
            onClick={onClose}
            className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}
            aria-label="Close"
            title="Close"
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
   JobsList Page (Table-only, palette)
----------------------------- */
export function JobsList() {
  const navigate = useNavigate();
  const [theme] = useThemeSync();

  // Palette (match UsersList)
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

  // Mount a small intro animation keyframe (parity with UsersList)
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

  /* -----------------------------
     Data state
  ----------------------------- */
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // UI state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [sortBy, setSortBy] = useState<keyof Job>('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showSuccessMessage, setShowSuccessMessage] = useState<string | null>(null);
  const [showErrorMessage, setShowErrorMessage] = useState<string | null>(null);

  const rowsPerPage = 12;

  /* -----------------------------
     Fetch & realtime
  ----------------------------- */
  useEffect(() => {
    fetchJobs();
    const channel = supabase
      .channel('jobs_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs' }, () => {
        fetchJobs();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, filterType, filterStatus]);

  const fetchJobs = async () => {
    try {
      setLoading(true);
      setError(null);

      const { data: jobsData, error: jobsError } = await supabase
        .from('jobs')
        .select('*')
        .order('created_at', { ascending: false });

      if (jobsError) throw jobsError;

      const transformed = (jobsData || []).map((j) => ({
        ...j,
        team_name: j.all_teams?.trim() ? j.all_teams : 'Unassigned',
      }));

      setJobs(transformed as Job[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch jobs');
      showError('Failed to fetch jobs');
    } finally {
      setLoading(false);
    }
  };

  /* -----------------------------
     Helpers
  ----------------------------- */
  const showMessage = (message: string) => {
    setShowSuccessMessage(message);
    setTimeout(() => setShowSuccessMessage(null), 3000);
  };

  const showError = (message: string) => {
    setShowErrorMessage(message);
    setTimeout(() => setShowErrorMessage(null), 3000);
  };

  const handleAddNewJob = () => navigate('/manager/jobs/new');

  const handleDeleteJob = async () => {
    if (!selectedJob) return;
    try {
      const { error: delErr } = await supabase.from('jobs').delete().eq('id', selectedJob.id);
      if (delErr) throw delErr;

      showMessage('Job deleted successfully');
      setShowDeleteConfirmModal(false);
      setSelectedJob(null);
      fetchJobs();
    } catch {
      showError('Failed to delete job');
    }
  };

  const handleSort = (field: keyof Job) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const formatGBP = (amount: number) =>
    new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(amount);

  /* -----------------------------
     Filter / sort / paginate
  ----------------------------- */
  const filteredJobs = jobs.filter((job) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      job.job_number.toLowerCase().includes(term) ||
      job.address.toLowerCase().includes(term) ||
      (job.team_name && job.team_name.toLowerCase().includes(term));

    const matchesType = filterType === 'all' || job.type === filterType;
    const matchesStatus = filterStatus === 'all' || (job.status || 'pending') === filterStatus;

    return matchesSearch && matchesType && matchesStatus;
  });

  const sortedJobs = [...filteredJobs].sort((a, b) => {
    const order = sortOrder === 'asc' ? 1 : -1;

    const aVal = a[sortBy];
    const bVal = b[sortBy];

    if (sortBy === 'start_date' || sortBy === 'end_date' || sortBy === 'created_at') {
      const aTime = new Date(String(aVal)).getTime();
      const bTime = new Date(String(bVal)).getTime();
      return (aTime - bTime) * order;
    }

    if (typeof aVal === 'number' && typeof bVal === 'number') {
      return (aVal - bVal) * order;
    }

    return String(aVal ?? '').localeCompare(String(bVal ?? '')) * order;
  });

  const totalPages = Math.ceil(sortedJobs.length / rowsPerPage);
  const pageSlice = sortedJobs.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);

  // Unique filter values
  const uniqueTypes = Array.from(new Set(jobs.map((j) => j.type)));
  const uniqueStatuses = Array.from(new Set(jobs.map((j) => j.status || 'pending')));

  // Stats
  const totalJobs = jobs.length;
  const completedJobs = jobs.filter((j) => j.status === 'completed').length;
  const pendingJobs = jobs.filter((j) => !j.status || j.status === 'pending').length;

  /* -----------------------------
     Loading / Error
  ----------------------------- */
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className={`${palette.subtle}`}>Loading jobs...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center p-4">
        <p className="text-red-500">Error: {error}</p>
        <Button onClick={fetchJobs} className="mt-4">
          Retry
        </Button>
      </div>
    );
  }

  /* -----------------------------
     Render
  ----------------------------- */
  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      {/* Success/Error Messages */}
      {showSuccessMessage && (
        <div className="fixed top-4 right-4 bg-emerald-500/10 text-emerald-400 p-4 rounded-lg shadow-lg z-[9998] border border-emerald-500/30">
          {showSuccessMessage}
        </div>
      )}
      {showErrorMessage && (
        <div className="fixed top-4 right-4 bg-red-500/10 text-red-400 p-4 rounded-lg shadow-lg z-[9998] border border-red-500/30">
          <div className="flex items-center space-x-2">
            <AlertTriangle size={20} />
            <span>{showErrorMessage}</span>
          </div>
        </div>
      )}

      <section
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]`}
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
                  Job Management
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 -mt-2">
          <StatsCard title="Total Jobs" value={totalJobs.toString()} icon={<Building2 className="h-6 w-6" />} palette={palette} />
          <StatsCard
            title="Completed"
            value={completedJobs.toString()}
            icon={<CheckCircle className="h-6 w-6 text-emerald-400" />}
            trend={totalJobs > 0 ? `${Math.round((completedJobs / totalJobs) * 100)}% complete` : undefined}
            palette={palette}
          />
          <StatsCard title="Pending" value={pendingJobs.toString()} icon={<Clock className="h-6 w-6 text-blue-400" />} palette={palette} />
        </div>

        {/* All Jobs - TABLE ONLY */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          {/* Controls */}
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Users className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">All Jobs</h2>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full lg:w-auto">
              {/* Search */}
              <div className="relative w-full sm:w-72">
                <Search className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`} size={18} />
                <input
                  type="text"
                  placeholder="Search jobs..."
                  className={`pl-10 pr-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent w-full text-current placeholder-white/60 dark:placeholder-white/60`}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              {/* Filters */}
              <div className="flex gap-2 w-full sm:w-auto">
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className={`px-3 py-3 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent text-current text-sm w-full sm:w-44`}
                >
                  <option value="all" className="text-black">
                    All Types
                  </option>
                  {uniqueTypes.map((t) => (
                    <option key={t} value={t} className="text-black">
                      {t}
                    </option>
                  ))}
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className={`px-3 py-3 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent text-current text-sm w-full sm:w-44`}
                >
                  <option value="all" className="text-black">
                    All Status
                  </option>
                  {uniqueStatuses.map((s) => (
                    <option key={s} value={s} className="text-black">
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <Button variant="primary" onClick={handleAddNewJob} leftIcon={<Plus size={18} />}>
                Add New Job
              </Button>
            </div>
          </div>

          {/* Sort Controls */}
          <div className={`flex flex-wrap items-center gap-2 mb-6 p-4 rounded-xl border ${palette.border} ${palette.accent}`}>
            <span className={`text-sm mr-2 ${palette.subtle}`}>Sort by:</span>
            {[
              { key: 'job_number', label: 'Job Number' },
              { key: 'address', label: 'Address' },
              { key: 'type', label: 'Type' },
              { key: 'start_date', label: 'Start Date' },
              { key: 'grand_total', label: 'Total Value' },
              { key: 'created_at', label: 'Created' },
            ].map(({ key, label }) => (
              <button
                key={key}
                onClick={() => handleSort(key as keyof Job)}
                className={`flex items-center space-x-1 px-3 py-1 rounded-lg text-sm transition-colors ${
                  sortBy === key ? 'bg-white/10 border ' + palette.border : 'hover:bg-white/5 border ' + palette.border
                }`}
              >
                <span>{label}</span>
                {sortBy === key && (sortOrder === 'asc' ? <SortAsc size={14} /> : <SortDesc size={14} />)}
              </button>
            ))}
          </div>

          {/* TABLE (wide + horizontal scroll) */}
          <div className={`rounded-xl border overflow-x-auto ${palette.border}`}>
            <table className="min-w-[1600px] w-full table-auto">
              <colgroup>
                <col className="w-32" />          {/* Job Number */}
                <col className="w-[34%]" />       {/* Address (wider) */}
                <col className="w-36" />          {/* Type */}
                <col className="w-36" />          {/* Status */}
                <col className="w-[20%]" />       {/* Team */}
                <col className="w-32" />          {/* Start Date */}
                <col className="w-32" />          {/* End Date */}
                <col className="w-28" />          {/* Total */}
                <col className="w-40" />          {/* Actions */}
              </colgroup>
              <thead>
                <tr className={`border-b ${palette.border} ${palette.accent}`}>
                  {[
                    'Job Number',
                    'Address',
                    'Type',
                    'Status',
                    'Team',
                    'Start Date',
                    'End Date',
                    'Total',
                    'Actions',
                  ].map((h) => (
                    <th
                      key={h}
                      className="text-left p-3 font-semibold uppercase tracking-[0.25em] text-xs"
                      title={h}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageSlice.map((job) => {
                  const statusClass =
                    job.status === 'completed'
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-400 border-amber-500/30';

                  return (
                    <tr key={job.id} className={`border-b ${palette.border} hover:bg-white/5 transition-colors align-top`}>
                      {/* Job Number AS LINK TO VIEW */}
                      <td className="p-3 font-medium">
                        <button
                          onClick={() => navigate(`/manager/job-details/${job.id}`)}
                          className="text-sky-400 hover:underline focus:underline outline-none"
                          title={`View job ${job.job_number}`}
                        >
                          {job.job_number}
                        </button>
                      </td>

                      {/* Address — wrap fully */}
                      <td className={`p-3 ${palette.subtle}`}>
                        <div className="flex items-start gap-2">
                          <MapPin className="h-4 w-4 flex-shrink-0 mt-1" />
                          <span className="whitespace-pre-wrap break-words leading-relaxed">
                            {job.address}
                          </span>
                        </div>
                      </td>

                      {/* Type */}
                      <td className="p-3">
                        <span className="px-3 py-1 rounded-full text-xs font-medium border bg-white/5 whitespace-nowrap">
                          {job.type}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="p-3">
                        <span className={`px-3 py-1 rounded-full text-xs font-medium border whitespace-nowrap ${statusClass}`}>
                          {job.status || 'Pending'}
                        </span>
                      </td>

                      {/* Team */}
                      <td className={`p-3 ${palette.subtle}`}>
                        <span className="whitespace-pre-wrap break-words">{job.team_name || 'Unassigned'}</span>
                      </td>

                      {/* Dates */}
                      <td
                        className={`p-3 ${palette.subtle}`}
                        title={new Date(job.start_date).toLocaleDateString('en-GB')}
                      >
                        {new Date(job.start_date).toLocaleDateString('en-GB')}
                      </td>

                      <td
                        className={`p-3 ${palette.subtle}`}
                        title={new Date(job.end_date).toLocaleDateString('en-GB')}
                      >
                        {new Date(job.end_date).toLocaleDateString('en-GB')}
                      </td>

                      {/* Total */}
                      <td className="p-3 text-emerald-400 font-medium" title={formatGBP(job.grand_total)}>
                        {formatGBP(job.grand_total)}
                      </td>

                      {/* Actions (View + Delete only) */}
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          {/* View */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/manager/job-details/${job.id}`)}
                            className="hover:bg-white/5"
                            aria-label="View"
                            title="View"
                          >
                            <Eye size={16} />
                          </Button>

                          {/* Delete */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedJob(job);
                              setShowDeleteConfirmModal(true);
                            }}
                            className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                            aria-label="Delete"
                            title="Delete"
                          >
                            <X size={16} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Empty State */}
          {pageSlice.length === 0 && (
            <div className="text-center py-12">
              <Building2 className="h-16 w-16 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">No jobs found</h3>
              <p className={`${palette.subtle} mb-6`}>
                {searchTerm || filterType !== 'all' || filterStatus !== 'all'
                  ? 'Try adjusting your search or filters'
                  : 'Get started by creating your first job'}
              </p>
              {!searchTerm && filterType === 'all' && filterStatus === 'all' && (
                <Button variant="primary" onClick={handleAddNewJob} leftIcon={<Plus size={18} />}>
                  Create First Job
                </Button>
              )}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center mt-8 space-x-2">
              <Button
                variant="ghost"
                onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
              >
                Previous
              </Button>

              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                let pageNum;
                if (totalPages <= 5) pageNum = i + 1;
                else if (currentPage <= 3) pageNum = i + 1;
                else if (currentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
                else pageNum = currentPage - 2 + i;

                return (
                  <button
                    key={pageNum}
                    className={`px-4 py-2 rounded-lg transition-colors border ${palette.border} ${
                      currentPage === pageNum ? 'bg-white/10' : 'hover:bg-white/5'
                    }`}
                    onClick={() => setCurrentPage(pageNum)}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <Button
                variant="ghost"
                onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Delete Confirmation Modal (Yes / No) */}
      <EnhancedModal
        isOpen={showDeleteConfirmModal}
        onClose={() => setShowDeleteConfirmModal(false)}
        title={`Are you sure you want to delete this job?`}
        palette={palette}
      >
        <div className="space-y-4">
          <div className="flex items-start space-x-3 text-amber-400">
            <AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium mb-2">
                This action cannot be undone and will permanently remove all related data.
              </p>
              {selectedJob && (
                <div className={`rounded-lg p-4 border ${palette.border} ${palette.card}`}>
                  <div className="space-y-1 text-sm">
                    <p>
                      <span className={`${palette.subtle}`}>Job Number:</span> {selectedJob.job_number}
                    </p>
                    <p>
                      <span className={`${palette.subtle}`}>Address:</span> {selectedJob.address}
                    </p>
                    <p>
                      <span className={`${palette.subtle}`}>Total Value:</span> {formatGBP(selectedJob.grand_total)}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              variant="ghost"
              onClick={() => setShowDeleteConfirmModal(false)}
              className="hover:bg-white/5"
            >
              No
            </Button>
            <Button
              variant="primary"
              onClick={handleDeleteJob}
              className="bg-red-600 hover:bg-red-700"
            >
              Yes
            </Button>
          </div>
        </div>
      </EnhancedModal>
    </div>
  );
}

export default JobsList;
