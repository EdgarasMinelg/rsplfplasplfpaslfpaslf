/* ──────────────────────────────────────────────────────────
 *  OperativeJobs.tsx
 *  – shows an operative all jobs assigned to their team
 *  – counts EVERY SOR code in `specification`
 *    (original codes + approved extras) for progress %
 * ────────────────────────────────────────────────────────── */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, FileText, Eye, Plus,
  Check, Clock, X, ChevronDown, ChevronRight,
  Shield, Briefcase, ChevronLeft
} from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

const STYLE_ID = "operative-jobs-animations";
const JOBS_PER_PAGE = 5;

// -----------------------------
// Theme & Utilities
// -----------------------------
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

/* ---------- types ---------- */
interface JobDisplay {
  id: string;
  address: string;
  assignedCodes: string;   // "completed / total"
  completion: number;      // %
  jobNumber: string;
}

interface ExtraWorkSubmission {
  id: string;
  job_id: string;
  sor_code: string;
  location: string;
  note: string;
  submitted_at: string;
  status: 'Pending' | 'Approved' | 'Rejected';
}

/* ---------- component ---------- */
export function OperativeJobs() {
  const navigate = useNavigate();
  const location = useLocation();
  const [theme] = useThemeSync();
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  const [jobs, setJobs] = useState<JobDisplay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  /* Pagination */
  const [currentPage, setCurrentPage] = useState(1);

  /* "extra-works" collapsibles */
  const [jobExtras, setJobExtras] = useState<Record<string, ExtraWorkSubmission[]>>({});
  const [expandedJobs, setExpandedJobs] = useState<Set<string>>(new Set());
  const [expandedExt, setExpandedExt] = useState<Set<string>>(new Set());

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

  // Inject animations CSS
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.innerHTML = `
      @keyframes operative-jobs-intro {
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

  // Intersection Observer for reveal animation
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

  /* ── initial load ── */
  useEffect(() => {
    fetchJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  /* ---------- main loader ---------- */
  const fetchJobs = async () => {
    try {
      setLoading(true);
      setError(null);

      // ── 1️⃣ Who am I? ───────────────────────────
      const { data: { user }, error: uErr } = await supabase.auth.getUser();
      if (uErr) throw uErr;
      if (!user) throw new Error('No logged-in user');

      // ── 2️⃣ Which team? ─────────────────────────
      const { data: userRow, error: rowErr } = await supabase
        .from('users').select('team_id').eq('id', user.id).single();
      if (rowErr) throw rowErr;
      if (!userRow?.team_id) throw new Error('You are not assigned to any team');
      const teamId = userRow.team_id;

      // ── 3️⃣ Jobs & assignment rows ──────────────
      const { data: assign, error: assErr } = await supabase
        .from('sor_code_assignments')
        .select('job_id, spec_id, jobs:job_id(address,job_number)')
        .eq('team_id', teamId);
      if (assErr) throw assErr;
      if (!assign?.length) {
        setJobs([]);
        return;
      }

      // build job metadata
      const jobMap = new Map<string, { address: string, jobNumber: string }>();
      assign.forEach(r => {
        if (!jobMap.has(r.job_id)) {
          jobMap.set(r.job_id, {
            address: r.jobs?.address ?? 'N/A',
            jobNumber: r.jobs?.job_number ?? 'N/A',
          });
        }
      });
      const jobIds = [...jobMap.keys()];

      // ── 4️⃣ Build your specIdsByJob map ─────────
      const specIdsByJob = assign.reduce<Record<string, Set<string>>>((acc, { job_id, spec_id }) => {
        if (!acc[job_id]) acc[job_id] = new Set();
        if (spec_id) acc[job_id].add(spec_id);
        return acc;
      }, {});

      // flatten into a single array
      const allAssignedSpecIds = Object.values(specIdsByJob)
        .reduce<string[]>((arr, s) => arr.concat(...s), []);

      // no specs → bail out
      if (allAssignedSpecIds.length === 0) {
        setJobs([]);
        return;
      }

      // ── 5️⃣ Fetch *only* those specs ─────────────
      const { data: specRows, error: specErr } = await supabase
        .from('specification')
        .select('job_id, id, sor_code, after_pics, checked')
        .in('id', allAssignedSpecIds);
      if (specErr) throw specErr;

      // ── 6️⃣ Compute totals & % exactly as manager does ──────────
      const totalMap = new Map<string, number>();
      const completedMap = new Map<string, number>();

      specRows.forEach(r => {
        const jId = r.job_id;
        // only count codes actually _assigned_ to this operative
        if (!specIdsByJob[jId]?.has(r.id)) return;

        // 1) total codes
        totalMap.set(jId, (totalMap.get(jId) || 0) + 1);

        // 2) completed = has any after-pics
        const done = Array.isArray(r.after_pics)
          ? r.after_pics.length > 0
          : !!r.after_pics;
        if (done) {
          completedMap.set(jId, (completedMap.get(jId) || 0) + 1);
        }
      });

      // ── 7️⃣ Build your JobDisplay list ──────────
      const finalJobs: JobDisplay[] = jobIds.map(jId => {
        const total = totalMap.get(jId) ?? 0;
        const completed = completedMap.get(jId) ?? 0;
        const pct = total ? Math.round((completed / total) * 100) : 0;
        const { address, jobNumber } = jobMap.get(jId)!;
        return { id: jId, address, jobNumber, assignedCodes: `${completed}/${total}`, completion: pct };
      });

      setJobs(finalJobs);

    } catch (e: any) {
      setError(e.message ?? 'Failed to load jobs');
    } finally {
      setLoading(false);
    }
  };

  /* ---------- extra-submissions helpers ---------- */
  const fetchExtras = async (jobId: string) => {
    try {
      const { data, error } = await supabase
        .from('extra_work_submissions')
        .select('*')
        .eq('job_id', jobId)
        .order('submitted_at', { ascending: false });
      if (error) throw error;
      setJobExtras(p => ({ ...p, [jobId]: data ?? [] }));
    } catch (e) {
      console.error(e);
      toast.error('Could not load extra submissions');
    }
  };

  const toggleExtras = (jobId: string) =>
    setExpandedExt(p => {
      const n = new Set(p);
      n.has(jobId) ? n.delete(jobId) : n.add(jobId);
      if (!jobExtras[jobId]) fetchExtras(jobId);
      return n;
    });

  const toggleJob = (jobId: string) =>
    setExpandedJobs(p => {
      const n = new Set(p);
      n.has(jobId) ? n.delete(jobId) : n.add(jobId);
      return n;
    });

  /* ---------- navigation ---------- */
  const viewSpec = (id: string) => navigate(`/operative/job/${id}`);
  const viewFiles = (id: string) => navigate(`/operative/job/${id}/files`);
  const viewExtras = (id: string) => navigate(`/operative/job/${id}/extras`);

  /* ---------- filter & pagination ---------- */
  const filtered = useMemo(() => {
    const t = searchTerm.toLowerCase().trim();
    if (!t) return jobs;
    return jobs.filter(j =>
      j.address.toLowerCase().includes(t) ||
      j.jobNumber.toLowerCase().includes(t)
    );
  }, [jobs, searchTerm]);

  // Reset to page 1 when search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const totalPages = Math.ceil(filtered.length / JOBS_PER_PAGE);
  const paginatedJobs = useMemo(() => {
    const start = (currentPage - 1) * JOBS_PER_PAGE;
    return filtered.slice(start, start + JOBS_PER_PAGE);
  }, [filtered, currentPage]);

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      // Scroll to top of list
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  /* ---------- render ---------- */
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
      <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
        <section className="flex min-h-screen w-full flex-col gap-6 px-6 py-12 lg:px-16 xl:px-24">
          <div className={`rounded-3xl border p-8 text-center ${palette.border} ${palette.card}`}>
            <X className="h-12 w-12 mx-auto mb-4 text-red-500" />
            <p className="text-red-500 font-medium">Error: {error}</p>
            <Button
              variant="primary"
              className="mt-4"
              onClick={() => fetchJobs()}
            >
              Try Again
            </Button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <section
        ref={sectionRef}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? "motion-safe:animate-[operative-jobs-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]" : "opacity-0"
        }`}
      >
        {/* Header */}
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}>
                  <Briefcase className="h-4 w-4" />
                  My Jobs
                </span>
              </div>
              <div>
                <h1 className="text-2xl font-bold">Job List</h1>
                <p className={`mt-2 text-sm ${palette.subtle}`}>
                  {filtered.length} job{filtered.length !== 1 ? 's' : ''} assigned to your team
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Search */}
        <div className={`rounded-3xl border p-4 transition ${palette.border} ${palette.card}`}>
          <div className="relative">
            <Search className={`absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 ${palette.subtle}`} />
            <input
              type="text"
              className={`w-full pl-12 pr-4 py-3 rounded-xl border bg-transparent transition focus:outline-none focus:ring-2 focus:ring-red-500/50 ${palette.border}`}
              placeholder="Search by address or job number..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className={`absolute right-4 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-white/10 transition ${palette.subtle}`}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Jobs List */}
        {filtered.length === 0 ? (
          <div className={`rounded-3xl border p-8 text-center ${palette.border} ${palette.card}`}>
            <Briefcase className={`h-12 w-12 mx-auto mb-4 ${palette.subtle}`} />
            <p className={palette.subtle}>
              {searchTerm ? 'No jobs match your search.' : 'No jobs found for your team.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {paginatedJobs.map(job => {
              const barColor =
                job.completion === 100 ? 'bg-emerald-500'
                  : job.completion === 0 ? 'bg-red-500'
                    : 'bg-amber-500';

              const completionColor =
                job.completion === 100 ? 'text-emerald-400'
                  : job.completion === 0 ? 'text-red-400'
                    : 'text-amber-400';

              return (
                <div
                  key={job.id}
                  className={`rounded-3xl border p-6 transition ${palette.border} ${palette.card}`}
                >
                  {/* Card Header */}
                  <div
                    className="flex items-center justify-between cursor-pointer"
                    onClick={() => toggleJob(job.id)}
                  >
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-lg truncate">{job.address}</h3>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 mt-2">
                        <span className={`text-sm ${palette.subtle}`}>
                          Job: {job.jobNumber}
                        </span>
                        <span className={`text-sm ${palette.subtle}`}>
                          Codes: {job.assignedCodes}
                        </span>
                      </div>
                      {/* Progress Bar */}
                      <div className="flex items-center gap-3 mt-3">
                        <div className={`flex-1 h-2 rounded-full overflow-hidden ${palette.accent}`}>
                          <div
                            className={`h-full ${barColor} transition-all duration-500`}
                            style={{ width: `${job.completion}%` }}
                          />
                        </div>
                        <span className={`text-sm font-bold min-w-[3rem] text-right ${completionColor}`}>
                          {job.completion}%
                        </span>
                      </div>
                    </div>
                    <div className={`p-2 rounded-lg ml-4 ${palette.accent}`}>
                      {expandedJobs.has(job.id) ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
                    </div>
                  </div>

                  {/* Expanded Actions */}
                  {expandedJobs.has(job.id) && (
                    <div className="mt-6 space-y-4">
                      {/* Action Buttons */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <Button
                          variant="secondary"
                          className="w-full"
                          onClick={() => viewSpec(job.id)}
                        >
                          <Eye className="h-4 w-4 mr-2" />
                          View Spec
                        </Button>
                        <Button
                          variant="secondary"
                          className="w-full"
                          onClick={() => viewFiles(job.id)}
                        >
                          <FileText className="h-4 w-4 mr-2" />
                          Job Files
                        </Button>
                        <Button
                          variant="primary"
                          className="w-full"
                          onClick={() => viewExtras(job.id)}
                        >
                          <Plus className="h-4 w-4 mr-2" />
                          Send Extras
                        </Button>
                      </div>

                      {/* Extra Submissions Toggle */}
                      <div className={`rounded-xl border p-4 ${palette.border} ${palette.accent}`}>
                        <button
                          onClick={() => toggleExtras(job.id)}
                          className="w-full flex items-center justify-between"
                        >
                          <span className="font-medium">Extra Submissions</span>
                          <div className={`p-1 rounded ${palette.card}`}>
                            {expandedExt.has(job.id) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </div>
                        </button>

                        {expandedExt.has(job.id) && (
                          <div className="mt-4">
                            {jobExtras[job.id]?.length ? (
                              <div className="space-y-3">
                                {jobExtras[job.id].map(ex => (
                                  <div
                                    key={ex.id}
                                    className={`rounded-xl p-4 border ${palette.border} ${palette.card}`}
                                  >
                                    {/* Status Badge */}
                                    <div className="flex items-center gap-2 mb-3">
                                      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
                                        ex.status === 'Approved'
                                          ? 'bg-emerald-500/20 text-emerald-400'
                                          : ex.status === 'Rejected'
                                            ? 'bg-red-500/20 text-red-400'
                                            : 'bg-amber-500/20 text-amber-400'
                                      }`}>
                                        {ex.status === 'Approved' && <Check className="h-3 w-3" />}
                                        {ex.status === 'Rejected' && <X className="h-3 w-3" />}
                                        {ex.status === 'Pending' && <Clock className="h-3 w-3" />}
                                        {ex.status === 'Approved' ? 'Approved (Added to Spec)' : ex.status}
                                      </span>
                                    </div>
                                    <div className="space-y-1 text-sm">
                                      <div className="flex">
                                        <span className={`w-16 ${palette.subtle}`}>SOR:</span>
                                        <span className="font-medium">{ex.sor_code}</span>
                                      </div>
                                      <div className="flex">
                                        <span className={`w-16 ${palette.subtle}`}>Loc:</span>
                                        <span>{ex.location}</span>
                                      </div>
                                      <div className="flex">
                                        <span className={`w-16 ${palette.subtle}`}>Note:</span>
                                        <span>{ex.note || '-'}</span>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <p className={`text-sm text-center py-4 ${palette.subtle}`}>
                                No extra submissions yet.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className={`rounded-3xl border p-4 transition ${palette.border} ${palette.card}`}>
            <div className="flex items-center justify-center gap-2">
              {/* Previous Button */}
              <button
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                className={`p-2 rounded-xl border transition ${palette.border} ${
                  currentPage === 1
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:bg-white/10'
                }`}
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              {/* Page Numbers */}
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                  <button
                    key={page}
                    onClick={() => goToPage(page)}
                    className={`min-w-[2.5rem] h-10 rounded-xl border text-sm font-medium transition ${palette.border} ${
                      currentPage === page
                        ? 'bg-red-500 text-white border-red-500'
                        : 'hover:bg-white/10'
                    }`}
                  >
                    {page}
                  </button>
                ))}
              </div>

              {/* Next Button */}
              <button
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                className={`p-2 rounded-xl border transition ${palette.border} ${
                  currentPage === totalPages
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:bg-white/10'
                }`}
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            {/* Page Info */}
            <p className={`text-center text-sm mt-3 ${palette.subtle}`}>
              Page {currentPage} of {totalPages} • Showing {paginatedJobs.length} of {filtered.length} jobs
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

export default OperativeJobs;