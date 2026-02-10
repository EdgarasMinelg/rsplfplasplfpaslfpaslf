import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, ChevronLeft, ChevronRight, Eye, X, History, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase';

const STYLE_ID = 'past-jobs-animations';

/* ---------------------------------------------
   Types
--------------------------------------------- */
interface Job {
  id: string;
  job_number: string;
  address: string;
  type: string;
  start_date: string;
  end_date: string;
  status: string;
  all_teams: string | null;
  created_at: string;
}

interface SpecCode {
  id: string;
  code_number: number | null;
  sor_code: string;
  location: string;
  notes: string | null;
  description: string | null;
  quantity: number;
  source: 'specification' | 'extra_work';
}

export function PastJobs() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const [userId, setUserId] = useState<string | null>(null);
  const [allJobs, setAllJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [teamFetched, setTeamFetched] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [userTeamName, setUserTeamName] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [jobCodes, setJobCodes] = useState<SpecCode[]>([]);

  const JOBS_PER_PAGE = 10;

  // Palette (matching project patterns)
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

  /* Mount animations CSS once */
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

  /* Reveal on view */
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

  /* Theme detection */
  useEffect(() => {
    const checkTheme = () => {
      const isDark = document.documentElement.classList.contains('dark');
      setTheme(isDark ? 'dark' : 'light');
    };
    checkTheme();
    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => observer.disconnect();
  }, []);

  /* Auth user */
  useEffect(() => {
    const initAuth = async () => {
      try {
        const { data } = await supabase.auth.getUser();
        setUserId(data.user?.id ?? null);
      } catch {
        setUserId(null);
      }
    };

    initAuth();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  /* Fetch user's team name */
  useEffect(() => {
    const fetchUserTeam = async () => {
      if (!userId) return;

      try {
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('team_id')
          .eq('id', userId)
          .single();

        if (userError) throw userError;

        if (userData?.team_id) {
          const { data: teamData, error: teamError } = await supabase
            .from('teams')
            .select('team_name')
            .eq('id', userData.team_id)
            .single();

          if (teamError) throw teamError;
          setUserTeamName(teamData?.team_name || null);
        } else {
          setUserTeamName(null);
        }
      } catch (error) {
        console.error('Error fetching user team:', error);
      } finally {
        setTeamFetched(true);
      }
    };

    fetchUserTeam();
  }, [userId]);

  /* Fetch jobs when team name is available */
  useEffect(() => {
    const fetchJobs = async () => {
      if (!teamFetched) return;

      if (!userTeamName) {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const { data: jobsData, error: jobsError } = await supabase
          .from('jobs')
          .select('id, job_number, address, type, start_date, end_date, status, all_teams, created_at')
          .not('all_teams', 'is', null)
          .order('created_at', { ascending: false });

        if (jobsError) throw jobsError;

        const teamJobs = (jobsData || []).filter((job) => {
          if (!job.all_teams) return false;
          return job.all_teams.toLowerCase().includes(userTeamName.toLowerCase());
        });

        teamJobs.sort((a, b) => {
          return new Date(b.start_date).getTime() - new Date(a.start_date).getTime();
        });

        setAllJobs(teamJobs);
      } catch (error) {
        console.error('Error fetching jobs:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchJobs();
  }, [teamFetched, userTeamName]);

  /* Handle View Codes button click */
  const handleViewCodes = async (job: Job) => {
    setSelectedJob(job);
    setIsModalOpen(true);
    setModalLoading(true);
    setJobCodes([]);

    try {
      // Fetch specification codes
      const { data: specData, error: specError } = await supabase
        .from('specification')
        .select('id, code_number, sor_code, location, notes, description, quantity')
        .eq('job_id', job.id)
        .order('code_number', { ascending: true });

      if (specError) throw specError;

      // Fetch approved extra work codes
      const { data: extraData, error: extraError } = await supabase
        .from('approved_extra_works')
        .select('id, sor_code, location, description, quantity')
        .eq('job_id', job.id);

      if (extraError) throw extraError;

      // Also fetch extra work submissions that are approved
      const { data: submissionsData, error: submissionsError } = await supabase
        .from('extra_work_submissions')
        .select('id, sor_code, location, description, quantity, note')
        .eq('job_id', job.id)
        .eq('status', 'approved');

      if (submissionsError) throw submissionsError;

      // Combine all codes
      const allCodes: SpecCode[] = [
        ...(specData || []).map((spec, index) => ({
          id: spec.id,
          code_number: spec.code_number || index + 1,
          sor_code: spec.sor_code,
          location: spec.location,
          notes: spec.notes,
          description: spec.description,
          quantity: spec.quantity,
          source: 'specification' as const,
        })),
        ...(extraData || []).map((extra) => ({
          id: extra.id,
          code_number: null,
          sor_code: extra.sor_code,
          location: extra.location,
          notes: null,
          description: extra.description,
          quantity: extra.quantity || 1,
          source: 'extra_work' as const,
        })),
        ...(submissionsData || []).map((sub) => ({
          id: sub.id,
          code_number: null,
          sor_code: sub.sor_code,
          location: sub.location,
          notes: sub.note,
          description: sub.description,
          quantity: sub.quantity || 1,
          source: 'extra_work' as const,
        })),
      ];

      // Remove duplicates based on sor_code + location combination for extra works
      const uniqueCodes = allCodes.reduce((acc: SpecCode[], current) => {
        const isDuplicate = acc.find(
          (item) =>
            item.source === 'extra_work' &&
            current.source === 'extra_work' &&
            item.sor_code === current.sor_code &&
            item.location === current.location
        );
        if (!isDuplicate) {
          acc.push(current);
        }
        return acc;
      }, []);

      setJobCodes(uniqueCodes);
    } catch (error) {
      console.error('Error fetching job codes:', error);
    } finally {
      setModalLoading(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedJob(null);
    setJobCodes([]);
  };

  const goToPage = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      // Scroll to top on page change
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Generate page numbers to display
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    const maxVisiblePages = 5;

    if (totalPages <= maxVisiblePages) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      if (currentPage <= 3) {
        for (let i = 1; i <= 4; i++) pages.push(i);
        pages.push('...');
        pages.push(totalPages);
      } else if (currentPage >= totalPages - 2) {
        pages.push(1);
        pages.push('...');
        for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1);
        pages.push('...');
        for (let i = currentPage - 1; i <= currentPage + 1; i++) pages.push(i);
        pages.push('...');
        pages.push(totalPages);
      }
    }
    return pages;
  };

  const filteredJobs = useMemo(() => {
    if (!searchTerm.trim()) return allJobs;
    const term = searchTerm.toLowerCase();
    return allJobs.filter(
      (job) =>
        job.job_number.toLowerCase().includes(term) ||
        job.address.toLowerCase().includes(term) ||
        job.type.toLowerCase().includes(term)
    );
  }, [allJobs, searchTerm]);

  const totalJobs = allJobs.length;
  const totalFilteredJobs = filteredJobs.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredJobs / JOBS_PER_PAGE));

  const paginatedJobs = useMemo(() => {
    const startIndex = (currentPage - 1) * JOBS_PER_PAGE;
    return filteredJobs.slice(startIndex, startIndex + JOBS_PER_PAGE);
  }, [filteredJobs, currentPage]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [searchTerm, totalPages, currentPage]);

  if (loading || !teamFetched) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!userTeamName) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4">
        <History className={`w-12 h-12 mb-4 ${palette.subtle}`} />
        <p className={palette.subtle}>You are not assigned to any team.</p>
      </div>
    );
  }

  return (
    <div ref={sectionRef} className="min-h-screen pb-8">
      {/* Header */}
      <section
        className="w-full px-4 pt-6 pb-4"
        style={{
          opacity: visible ? 1 : 0,
          animation: visible ? 'hero3-intro 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards' : 'none',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-xl ${palette.card} ${palette.border} border`}
              style={{ boxShadow: `0 1px 4px ${palette.glow}` }}
            >
              <History className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className={`text-xl font-bold ${palette.text}`}>Past Jobs</h1>
              <p className={`text-sm ${palette.subtle}`}>
                {searchTerm
                  ? `${totalFilteredJobs} of ${totalJobs} job${totalJobs !== 1 ? 's' : ''}`
                  : `${totalJobs} job${totalJobs !== 1 ? 's' : ''} found`}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Search Bar */}
      <section
        className="px-4 pb-4"
        style={{
          opacity: visible ? 1 : 0,
          animation: visible ? 'hero3-intro 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.05s forwards' : 'none',
        }}
      >
        <div className={`relative ${palette.card} ${palette.border} border rounded-2xl`}>
          <Search className={`absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 ${palette.subtle}`} />
          <input
            type="text"
            placeholder="Search by job number, address, or type..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className={`w-full pl-12 pr-4 py-3 bg-transparent ${palette.text} placeholder:${palette.subtle} focus:outline-none rounded-2xl`}
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className={`absolute right-4 top-1/2 -translate-y-1/2 p-1 rounded-full ${palette.accent} transition-all active:scale-95`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* Content */}
      <section
        className="px-4"
        style={{
          opacity: visible ? 1 : 0,
          animation: visible ? 'hero3-intro 0.8s cubic-bezier(0.16, 1, 0.3, 1) 0.1s forwards' : 'none',
        }}
      >
        {paginatedJobs.length === 0 ? (
          <div
            className={`flex flex-col items-center justify-center py-16 rounded-3xl ${palette.card} ${palette.border} border`}
          >
            <History className={`w-12 h-12 mb-4 ${palette.subtle}`} />
            <p className={palette.subtle}>
              {searchTerm ? 'No jobs match your search.' : 'No past jobs found for your team.'}
            </p>
          </div>
        ) : (
          <>
            {/* Jobs List */}
            <div className="space-y-3">
              {paginatedJobs.map((job, index) => (
                <div
                  key={job.id}
                  className={`${palette.card} ${palette.border} border rounded-2xl p-4 transition-all duration-200 hover:scale-[1.01]`}
                  style={{
                    boxShadow: `0 2px 8px ${palette.glow}`,
                    animation: visible
                      ? `hero3-intro 0.6s cubic-bezier(0.16, 1, 0.3, 1) ${0.1 + index * 0.05}s forwards`
                      : 'none',
                    opacity: 0,
                  }}
                >
                  {/* Mobile Layout - Stacked */}
                  <div className="flex flex-col gap-3">
                    {/* Job Info Row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className={`font-bold text-primary text-base`}>{job.job_number}</span>
                          <span
                            className={`px-2 py-0.5 text-xs rounded-full ${palette.accent} ${palette.text} font-medium`}
                          >
                            {job.type}
                          </span>
                        </div>
                        <p className={`text-sm ${palette.subtle} line-clamp-2`}>{job.address}</p>
                      </div>
                    </div>

                    {/* View Codes Button - Full Width on Mobile */}
                    <button
                      onClick={() => handleViewCodes(job)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-primary text-white rounded-xl hover:bg-primary/90 active:scale-[0.98] transition-all duration-200"
                    >
                      <Eye className="w-4 h-4" />
                      View Codes
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-6 space-y-3">
                <div className="flex items-center justify-center gap-1">
                  <button
                    onClick={() => goToPage(currentPage - 1)}
                    disabled={currentPage === 1}
                    className={`p-2.5 rounded-xl ${palette.card} ${palette.border} border disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95`}
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>

                  <div className="flex items-center gap-1">
                    {getPageNumbers().map((page, index) => (
                      <React.Fragment key={index}>
                        {page === '...' ? (
                          <span className={`px-2 ${palette.subtle}`}>...</span>
                        ) : (
                          <button
                            onClick={() => goToPage(page as number)}
                            className={`min-w-[40px] h-10 rounded-xl text-sm font-medium transition-all active:scale-95 ${
                              currentPage === page
                                ? 'bg-primary text-white'
                                : `${palette.card} ${palette.border} border ${palette.text}`
                            }`}
                          >
                            {page}
                          </button>
                        )}
                      </React.Fragment>
                    ))}
                  </div>

                  <button
                    onClick={() => goToPage(currentPage + 1)}
                    disabled={currentPage === totalPages}
                    className={`p-2.5 rounded-xl ${palette.card} ${palette.border} border disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95`}
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Page indicator */}
                <p className={`text-center text-sm ${palette.subtle}`}>
                  Page {currentPage} of {totalPages}
                </p>
              </div>
            )}
          </>
        )}
      </section>

      {/* View Codes Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={closeModal}
        >
          <div
            className={`${palette.card} ${palette.border} border w-full sm:max-w-lg sm:mx-4 max-h-[85vh] sm:max-h-[80vh] overflow-hidden flex flex-col rounded-t-3xl sm:rounded-3xl`}
            onClick={(e) => e.stopPropagation()}
            style={{ boxShadow: `0 -4px 32px ${palette.glow}` }}
          >
            {/* Modal Header */}
            <div className={`flex items-center justify-between p-4 border-b ${palette.border}`}>
              <div className="flex-1 min-w-0 pr-4">
                <h2 className={`text-lg font-bold ${palette.text}`}>Job Codes</h2>
                {selectedJob && (
                  <p className={`text-sm ${palette.subtle} truncate`}>
                    {selectedJob.job_number} • {selectedJob.address}
                  </p>
                )}
              </div>
              <button
                onClick={closeModal}
                className={`p-2 rounded-xl ${palette.accent} transition-all active:scale-95`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-auto p-4 overscroll-contain">
              {modalLoading ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3">
                  <Loader2 className="w-10 h-10 animate-spin text-primary" />
                  <p className={`text-sm ${palette.subtle}`}>Loading job codes...</p>
                </div>
              ) : jobCodes.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16">
                  <Eye className={`w-10 h-10 mb-3 ${palette.subtle}`} />
                  <p className={palette.subtle}>No codes found for this job.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {jobCodes.map((code, index) => (
                    <div
                      key={code.id}
                      className={`p-3 rounded-xl border transition-all ${
                        code.source === 'extra_work'
                          ? 'border-amber-500/30 bg-amber-500/10'
                          : `${palette.border} ${palette.accent}`
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {/* Code Number Badge */}
                        <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center">
                          <span className="text-xs font-bold text-primary">
                            {code.code_number || index + 1}
                          </span>
                        </div>

                        {/* Code Details */}
                        <div className="flex-1 min-w-0 space-y-1.5">
                          {/* SOR Code + Extra Badge */}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`font-mono text-sm font-bold ${palette.text}`}>
                              {code.sor_code}
                            </span>
                            {code.source === 'extra_work' && (
                              <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-500/25 text-amber-500 font-bold uppercase">
                                Extra
                              </span>
                            )}
                          </div>

                          {/* Location */}
                          <p className={`text-sm ${palette.subtle}`}>
                            <span className="font-medium">Location:</span> {code.location}
                          </p>

                          {/* Description */}
                          {code.description && (
                            <p className={`text-sm ${palette.subtle} line-clamp-2`}>
                              <span className="font-medium">Description:</span> {code.description}
                            </p>
                          )}

                          {/* Notes */}
                          {code.notes && (
                            <p className={`text-sm ${palette.subtle} line-clamp-2`}>
                              <span className="font-medium">Notes:</span> {code.notes}
                            </p>
                          )}

                          {/* Quantity */}
                          <p className={`text-sm ${palette.text}`}>
                            <span className={`font-medium ${palette.subtle}`}>QTY:</span>{' '}
                            <span className="font-bold text-primary">{code.quantity}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            {!modalLoading && jobCodes.length > 0 && (
              <div className={`p-4 border-t ${palette.border}`}>
                <p className={`text-center text-sm ${palette.subtle}`}>
                  {jobCodes.filter((c) => c.source === 'specification').length} specification codes
                  {jobCodes.filter((c) => c.source === 'extra_work').length > 0 && (
                    <span className="text-amber-500">
                      {' '}
                      • {jobCodes.filter((c) => c.source === 'extra_work').length} extra work codes
                    </span>
                  )}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default PastJobs;