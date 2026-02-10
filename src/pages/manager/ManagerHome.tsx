// src/pages/manager/ManagerHome.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Calendar,
  Download,
  Clock,
  CheckCircle,
  Zap,
  Building2,
  Shield,
  ChevronDown,
  ChevronUp,
  Cake,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { calculateProgress } from '../../lib/calculateProgress';
import { toast } from 'react-hot-toast';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { CleaningStatus } from '../../lib/constants';

const STYLE_ID = "manager-home-animations";

// -----------------------------
// Types
// -----------------------------
interface BriefAddress {
  id: string;
  address: string;
  created_at: string;
}

// Team type set (order matters for the filter bar in BUILD view)
type TeamTypeString =
  | 'RS MULTITRADER'
  | 'ELECTRIC'
  | 'CLEANING / DECS'
  | 'CLEARANCE'
  | 'SUBCONTRACTOR';

interface BriefEntry {
  teamName: string;
  teamType: string | null; // may be null/unknown
  jobAddresses: BriefAddress[];
}

interface CompletionData {
  jobId: string;
  address: string;
  completion: number;
  checkedPercent: number;
  surveyor: string | null;
  endDate: string;
  endStatus: CleaningStatus;
}

interface UpcomingBirthday {
  id: string;
  name: string;
  dateOfBirth: string;
  bdayDate: string; // formatted day/month
  daysUntil: number;
  willBeAge: number;
}

// Tabs
type DashboardTab = 'BUILD' | 'ELEC';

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

// -----------------------------
// Birthday Calculation Helpers
// -----------------------------
function calculateUpcomingBirthdays(users: { id: string; name: string | null; date_of_birth: string | null }[]): UpcomingBirthday[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const results: UpcomingBirthday[] = [];

  for (const user of users) {
    if (!user.date_of_birth || !user.name) continue;

    const dob = new Date(user.date_of_birth);
    const birthMonth = dob.getMonth();
    const birthDay = dob.getDate();
    const birthYear = dob.getFullYear();

    // Calculate this year's birthday
    let nextBirthday = new Date(today.getFullYear(), birthMonth, birthDay);
    nextBirthday.setHours(0, 0, 0, 0);

    // If birthday has passed this year, use next year's birthday
    if (nextBirthday < today) {
      nextBirthday = new Date(today.getFullYear() + 1, birthMonth, birthDay);
    }

    // Calculate days until birthday
    const timeDiff = nextBirthday.getTime() - today.getTime();
    const daysUntil = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));

    // Calculate age they will be on their birthday
    const willBeAge = nextBirthday.getFullYear() - birthYear;

    // Format birthday as DD/MM
    const bdayDate = `${String(birthDay).padStart(2, '0')}/${String(birthMonth + 1).padStart(2, '0')}`;

    results.push({
      id: user.id,
      name: user.name,
      dateOfBirth: user.date_of_birth,
      bdayDate,
      daysUntil,
      willBeAge,
    });
  }

  // Sort by days until (closest first)
  results.sort((a, b) => a.daysUntil - b.daysUntil);

  return results;
}

// -----------------------------
// DailyBriefWidget
// -----------------------------
function DailyBriefWidget({
  date,
  briefs,
  completionData,
  palette,
  borderColor,
}: {
  date: Date;
  briefs: BriefEntry[];
  completionData: CompletionData[];
  palette: any;
  /** Optional override for border color (used in ELEC tab for teal lines) */
  borderColor?: string;
}) {
  const navigate = useNavigate();

  const handleDownload = () => {
    const content = briefs
      .map(
        (brief) =>
          `${brief.teamName}\n${brief.jobAddresses
            .map((j) => j.address)
            .join('\n')}`
      )
      .join('\n\n');
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-brief-${date.toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}
      style={borderColor ? { borderColor } : undefined}
    >
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center space-x-3 mb-2">
            <Calendar className="h-6 w-6" />
            <h2 className="text-2xl font-semibold tracking-tight">Daily Brief</h2>
          </div>
          <p className={`text-sm ${palette.subtle}`}>
            {date.toLocaleDateString('en-GB', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </p>
        </div>
        <button
          onClick={handleDownload}
          className={`rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.35em] transition ${palette.border} hover:bg-white/5`}
          style={borderColor ? { borderColor } : undefined}
        >
          <Download size={16} className="inline mr-2" />
          Export
        </button>
      </div>

      {briefs.length === 0 ? (
        <div className="text-center py-12">
          <Building2 className={`h-12 w-12 mx-auto mb-4 ${palette.subtle}`} />
          <p className={palette.subtle}>No active teams today</p>
        </div>
      ) : (
        <div className="space-y-6">
          {briefs.map((brief, bi) => (
            <div
              key={bi}
              className={`rounded-xl p-6 border transition ${palette.border} ${palette.accent}`}
              style={borderColor ? { borderColor } : undefined}
            >
              <div className="flex items-center space-x-3 mb-4">
                <Users className="h-5 w-5" />
                <h3 className="text-lg font-semibold tracking-tight">
                  {brief.teamName}
                </h3>
                <span className={`px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.3em] ${palette.accent}`}>
                  {brief.teamType ?? 'UNKNOWN'}
                </span>
                <span className={`px-3 py-1 rounded-full text-xs uppercase tracking-[0.3em] ${palette.accent}`}>
                  {brief.jobAddresses.length} jobs
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm table-fixed">
                  <colgroup>
                    <col style={{ width: '35%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '10%' }} />
                    <col style={{ width: '15%' }} />
                    <col style={{ width: '12%' }} />
                    <col style={{ width: '18%' }} />
                  </colgroup>
                  <thead>
                    <tr
                      className={`border-b ${palette.border}`}
                      style={borderColor ? { borderColor } : undefined}
                    >
                      <th className={`px-3 py-2 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                        Address
                      </th>
                      <th className={`px-3 py-2 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                        Complete
                      </th>
                      <th className={`px-3 py-2 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                        Checked
                      </th>
                      <th className={`px-3 py-2 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                        Surveyor
                      </th>
                      <th className={`px-3 py-2 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                        End Date
                      </th>
                      <th className={`px-3 py-2 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {brief.jobAddresses.map((job, ji) => {
                      const entry = completionData.find(
                        (c) => c.jobId === job.id
                      );
                      const completion = entry?.completion ?? 0;
                      const checkedPercent = entry?.checkedPercent ?? 0;
                      const surveyor = entry?.surveyor ?? '';
                      const endDate = entry?.endDate
                        ? new Date(entry.endDate).toLocaleDateString('en-GB')
                        : '';
                      const endStatus: CleaningStatus =
                        (entry as any)?.endStatus ?? 'Cleaning In Progress';

                      const broomColour = (() => {
                        switch (endStatus) {
                          case 'Cleaned':
                            return 'text-emerald-400';
                          case 'Cleaning In Progress':
                            return 'text-amber-400';
                          case 'To Be Cleaned':
                            return 'text-yellow-400';
                          case 'To Be Cleaned (B/W)':
                            return 'text-sky-400';
                          default:
                            return 'text-red-400';
                        }
                      })();

                      const compColor =
                        completion === 100
                          ? 'text-emerald-400'
                          : completion === 90
                          ? 'text-yellow-400'
                          : 'text-red-400';

                      const checkColor =
                        checkedPercent === 100
                          ? 'text-emerald-400'
                          : 'text-red-400';

                      return (
                        <tr
                          key={ji}
                          onClick={() =>
                            navigate(`/manager/job-details/${job.id}`)
                          }
                          className={`cursor-pointer hover:bg-white/5 transition-colors border-b ${palette.border}`}
                          style={borderColor ? { borderColor } : undefined}
                        >
                          <td className="px-3 py-3 font-medium truncate" title={job.address}>
                            {job.address}
                          </td>
                          <td className={`px-3 py-3 font-bold ${compColor}`}>
                            {completion}%
                          </td>
                          <td className={`px-3 py-3 font-bold ${checkColor}`}>
                            {checkedPercent}%
                          </td>
                          <td className="px-3 py-3 truncate" title={surveyor}>
                            {surveyor}
                          </td>
                          <td className={`px-3 py-3 ${palette.subtle}`}>
                            {endDate}
                          </td>
                          <td className={`px-3 py-3 font-medium text-xs uppercase tracking-[0.2em] truncate ${broomColour}`} title={endStatus}>
                            {endStatus}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// -----------------------------
// UpcomingBirthdaysWidget
// -----------------------------
function UpcomingBirthdaysWidget({
  birthdays,
  palette,
  isExpanded,
  onToggle,
}: {
  birthdays: UpcomingBirthday[];
  palette: any;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <div className={`rounded-3xl border p-6 transition ${palette.border} ${palette.card}`}>
      {/* Collapsible Header */}
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between"
      >
        <div className="flex items-center space-x-3">
          <span className="text-2xl">🎂</span>
          <h2 className="text-xl font-semibold tracking-tight">Upcoming Birthdays</h2>
          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-[0.3em] ${palette.accent}`}>
            {birthdays.length}
          </span>
        </div>
        <div className={`p-2 rounded-lg transition-colors hover:bg-white/5 ${palette.subtle}`}>
          {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </div>
      </button>

      {/* Collapsible Content */}
      {isExpanded && (
        <div className="mt-6">
          {birthdays.length === 0 ? (
            <div className="text-center py-8">
              <Cake className={`h-10 w-10 mx-auto mb-3 ${palette.subtle}`} />
              <p className={palette.subtle}>No upcoming birthdays</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className={`border-b ${palette.border} ${palette.accent}`}>
                    <th className={`px-4 py-3 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                      Name
                    </th>
                    <th className={`px-4 py-3 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                      B-Day Date
                    </th>
                    <th className={`px-4 py-3 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                      Days Until
                    </th>
                    <th className={`px-4 py-3 text-left font-semibold uppercase tracking-[0.25em] text-xs ${palette.subtle}`}>
                      Will Be
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {birthdays.map((bday) => {
                    // Color coding for days until
                    let daysColor = palette.subtle;
                    if (bday.daysUntil === 0) {
                      daysColor = 'text-emerald-400 font-bold';
                    } else if (bday.daysUntil <= 7) {
                      daysColor = 'text-amber-400 font-semibold';
                    } else if (bday.daysUntil <= 30) {
                      daysColor = 'text-blue-400';
                    }

                    return (
                      <tr
                        key={bday.id}
                        className={`border-b ${palette.border} hover:bg-white/5 transition-colors`}
                      >
                        <td className="px-4 py-3 font-medium">{bday.name}</td>
                        <td className={`px-4 py-3 ${palette.subtle}`}>{bday.bdayDate}</td>
                        <td className={`px-4 py-3 ${daysColor}`}>
                          {bday.daysUntil === 0 ? '🎉 Today!' : `${bday.daysUntil} day${bday.daysUntil !== 1 ? 's' : ''}`}
                        </td>
                        <td className={`px-4 py-3 ${palette.subtle}`}>{bday.willBeAge} years</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// -----------------------------
// ManagerHome
// -----------------------------
export function ManagerHome() {
  const navigate = useNavigate();
  const [theme] = useThemeSync();
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  const [loading, setLoading] = useState(true);
  const [dailyBriefs, setDailyBriefs] = useState<BriefEntry[]>([]);
  const [pendingExtras, setPending] = useState<
    { jobId: string; address: string; codeCount: number }[]
  >([]);
  const [completionData, setCompletion] = useState<CompletionData[]>([]);
  const [upcomingBirthdays, setUpcomingBirthdays] = useState<UpcomingBirthday[]>([]);

  const [showAllPendingExtras, setShowAllPendingExtras] = useState(false);
  const [showAllCleaningAllocations, setShowAllCleaningAllocations] = useState(false);
  const [birthdaysExpanded, setBirthdaysExpanded] = useState(false);

  // Tabs
  const [activeTab, setActiveTab] = useState<DashboardTab>('BUILD');

  // Filter by team_type (BUILD tab only)
  const [teamTypeFilter, setTeamTypeFilter] = useState<TeamTypeString | null>(null);

  const toBeAllocated = completionData.filter(
    (c) =>
      c.endStatus === 'To Be Cleaned' ||
      c.endStatus === 'To Be Cleaned (B/W)'
  );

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

  // ELEC tab teal border override
  const isElecTab = activeTab === 'ELEC';
  const elecBorderColor = isElecTab ? '#008080' : undefined;

  // animations css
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
      @keyframes hero3-orbit {
        0% { stroke-dashoffset: 0; transform: rotate(0deg); }
        100% { stroke-dashoffset: -64; transform: rotate(360deg); }
      }
      @keyframes hero3-grid {
        0%, 100% { transform: rotate(-2deg); opacity: 0.7; }
        50% { transform: rotate(2deg); opacity: 1; }
      }
      @keyframes hero3-pulse {
        0%, 100% { stroke-dasharray: 0 200; opacity: 0.2; }
        45%, 60% { stroke-dasharray: 200 0; opacity: 1; }
      }
    `;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, []);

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

  async function fetchDailyBriefs() {
    try {
      const PAGE = 1000;
      let from = 0;
      let all: any[] = [];
      while (true) {
        const { data, error } = await supabase
          .from('sor_code_assignments')
          .select(`job_id,teams(team_name,team_type),jobs(address,status,created_at)`)
          .not('jobs.status','eq','completed')
          .order('created_at',{ foreignTable:'jobs', ascending:false })
          .range(from, from + PAGE - 1);

        if (error) throw error;
        if (!data?.length) break;
        all.push(...data);
        if (data.length < PAGE) break;
        from += PAGE;
      }

      // Map by team with attached team_type
      const m = new Map<string, { teamType: string | null; addrs: BriefAddress[] }>();
      all.forEach((r: any) => {
        const teamName = r.teams?.team_name ?? 'Unknown Team';
        const teamType = r.teams?.team_type ?? null;
        const entry: BriefAddress = {
          id: r.job_id,
          address: r.jobs?.address || '',
          created_at: r.jobs?.created_at || '',
        };
        if (!m.has(teamName)) m.set(teamName, { teamType, addrs: [] });
        m.get(teamName)!.addrs.push(entry);
      });

      const briefs: BriefEntry[] = Array.from(m.entries())
        .map(([teamName, { teamType, addrs }]) => {
          const unique = addrs.filter(
            (a, i) => addrs.findIndex((x) => x.id === a.id) === i
          );
          unique.sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime()
          );
          return { teamName, teamType, jobAddresses: unique };
        })
        .sort((a, b) => a.teamName.localeCompare(b.teamName));

      // For ELEC tab, keep only ELECTRIC teams in the brief
      setDailyBriefs(
        activeTab === 'ELEC'
          ? briefs.filter(b => (b.teamType ?? '').toUpperCase() === 'ELECTRIC')
          : briefs
      );
    } catch {
      toast.error('Failed to load daily briefs');
    }
  }

  async function fetchPendingExtras() {
    try {
      // Pull job type along with address so we can filter by tab
      const { data } = await supabase
        .from('extra_work_submissions')
        .select(`job_id,jobs!extra_work_submissions_job_id_fkey(address,type)`)
        .ilike('status','pending');

      // Filter by tab: BUILD => VOID/OTHER_WORKS ; ELEC => ELECTRIC
      const filtered = (data ?? []).filter((row: any) => {
        const t = (row.jobs?.type ?? '').toUpperCase();
        if (activeTab === 'ELEC') return t === 'ELECTRIC';
        // BUILD
        return t === 'VOID' || t === 'OTHER_WORKS';
      });

      const m = new Map<string, { address: string; count: number }>();
      filtered.forEach((i: any) => {
        const id = i.job_id;
        const addr = i.jobs?.address || 'Unknown';
        if (!m.has(id)) m.set(id, { address: addr, count: 1 });
        else m.get(id)!.count++;
      });
      setPending(
        Array.from(m.entries()).map(([jobId, { address, count }]) => ({
          jobId,
          address,
          codeCount: count,
        }))
      );
    } catch {
      toast.error('Failed to load pending extras');
    }
  }

  async function fetchJobCompletions() {
    try {
      const { data: activeRows } = await supabase
        .from('liveboard')
        .select('job_id');
      const activeIds = (activeRows ?? []).map((r: any) => r.job_id);
      if (!activeIds.length) {
        setCompletion([]);
        return;
      }
      const { data: jobs } = await supabase
        .from('jobs')
        .select('id,address,surveyor,end_date,endjobstatus')
        .in('id', activeIds);
      if (!jobs) return;

      const arr = await Promise.all(
        jobs.map(async (job: any) => {
          const { completion, checkedPercent } = await calculateProgress(
            job.id
          );
          return {
            jobId: job.id,
            address: job.address,
            completion,
            checkedPercent,
            surveyor: job.surveyor,
            endDate: job.end_date,
            endStatus: job.endjobstatus as CleaningStatus,
          };
        })
      );
      setCompletion(arr);
    } catch {
      toast.error('Failed to load job metrics');
    }
  }

  async function fetchUpcomingBirthdays() {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, date_of_birth')
        .eq('is_active', true)
        .not('date_of_birth', 'is', null);

      if (error) throw error;

      const birthdays = calculateUpcomingBirthdays(data || []);
      setUpcomingBirthdays(birthdays);
    } catch {
      toast.error('Failed to load upcoming birthdays');
    }
  }

  // Initial fetch
  useEffect(() => {
    Promise.all([
      fetchDailyBriefs(),
      fetchPendingExtras(),
      fetchJobCompletions(),
      fetchUpcomingBirthdays(),
    ]).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refetch when switching tabs
  useEffect(() => {
    setLoading(true);
    Promise.all([fetchDailyBriefs(), fetchPendingExtras(), fetchJobCompletions()]).finally(
      () => setLoading(false)
    );
    // Clear filter when leaving BUILD
    if (activeTab !== 'BUILD') setTeamTypeFilter(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // BUILD-only filter
  const filteredBriefs = useMemo(() => {
    if (activeTab === 'ELEC') return dailyBriefs; // already filtered to ELECTRIC
    if (!teamTypeFilter) return dailyBriefs;
    return dailyBriefs.filter(b => (b.teamType ?? '').toUpperCase() === teamTypeFilter);
  }, [dailyBriefs, teamTypeFilter, activeTab]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className="text-slate-400">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  const FilterButton: React.FC<{
    label: TeamTypeString;
    active: boolean;
    onClick: () => void;
  }> = ({ label, active, onClick }) => (
    <button
      onClick={onClick}
      className={[
        "px-4 py-2 rounded-full border text-[11px] font-semibold uppercase tracking-[0.35em] transition",
        active ? "bg-white/10" : "hover:bg-white/5",
        palette.border
      ].join(" ")}
      title={active ? "Click to clear filter" : `Filter: ${label}`}
    >
      {label}
    </button>
  );

  const TabButton: React.FC<{
    label: string;
    active: boolean;
    onClick: () => void;
  }> = ({ label, active, onClick }) => (
    <button
      onClick={onClick}
      className={[
        "px-4 py-2 rounded-full border text-[11px] font-bold uppercase tracking-[0.35em] transition",
        active ? "bg-white/10" : "hover:bg-white/5",
        palette.border
      ].join(" ")}
    >
      {label}
    </button>
  );

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <section
        ref={sectionRef}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? "motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]" : "opacity-0"
        }`}
      >
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}>
                  <Shield className="h-4 w-4" />
                  RSC Command Deck
                </span>
              </div>
              {/* -------- Tabs below the title -------- */}
              <div className="flex items-center gap-3">
                <TabButton
                  label="RS - BUILD"
                  active={activeTab === 'BUILD'}
                  onClick={() => setActiveTab('BUILD')}
                />
                <TabButton
                  label="RS - ELEC"
                  active={activeTab === 'ELEC'}
                  onClick={() => setActiveTab('ELEC')}
                />
              </div>
            </div>
          </div>
        </header>

        {/* Top tiles */}
        {activeTab === 'BUILD' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 -mt-2">
            {/* Awaiting Approval */}
            <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
              <div className="flex items-center space-x-3 mb-6">
                <Clock className="h-6 w-6 text-amber-400" />
                <h2 className="text-xl font-semibold tracking-tight">Awaiting Approval</h2>
                <span className="px-3 py-1 bg-amber-500/20 text-amber-400 rounded-full text-xs font-bold uppercase tracking-[0.3em]">
                  {pendingExtras.length}
                </span>
              </div>
              {pendingExtras.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle className="h-10 w-10 text-emerald-400 mx-auto mb-3" />
                  <p className={palette.subtle}>All extras approved</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {(showAllPendingExtras
                    ? pendingExtras
                    : pendingExtras.slice(0, 3)
                  ).map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => navigate(`/manager/job-details/${item.jobId}`)}
                      className={`p-4 rounded-xl hover:bg-white/5 transition-colors cursor-pointer border ${palette.border}`}
                    >
                      <p className="font-medium mb-1">{item.address}</p>
                      <p className="text-sm text-amber-400 uppercase tracking-[0.2em]">
                        {item.codeCount} pending extra{item.codeCount !== 1 ? 's' : ''}
                      </p>
                    </div>
                  ))}
                  {!showAllPendingExtras && pendingExtras.length > 3 && (
                    <p
                      className={`text-center text-sm cursor-pointer uppercase tracking-[0.3em] ${palette.subtle}`}
                      onClick={() => setShowAllPendingExtras(true)}
                    >
                      +{pendingExtras.length - 3} more items
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Cleaning To Be Allocated (BUILD only) */}
            <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
              <div className="flex items-center space-x-3 mb-6">
                <Zap className="h-6 w-6 text-blue-400" />
                <h2 className="text-xl font-semibold tracking-tight">
                  Cleaning To Be Allocated
                </h2>
              </div>
              {toBeAllocated.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle className="h-10 w-10 text-emerald-400 mx-auto mb-3" />
                  <p className={palette.subtle}>Nothing waiting</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {(showAllCleaningAllocations
                    ? toBeAllocated
                    : toBeAllocated.slice(0, 3)
                  ).map((c, idx) => (
                    <div
                      key={idx}
                      onClick={() => navigate(`/manager/job-details/${c.jobId}`)}
                      className={`p-4 rounded-xl hover:bg-white/5 transition-colors cursor-pointer border ${palette.border}`}
                    >
                      <p className="font-medium mb-1">{c.address}</p>
                      <p className="text-sm text-blue-400 uppercase tracking-[0.2em]">{c.endStatus}</p>
                    </div>
                  ))}
                  {!showAllCleaningAllocations && toBeAllocated.length > 3 && (
                    <p
                      className={`text-center text-sm cursor-pointer uppercase tracking-[0.3em] ${palette.subtle}`}
                      onClick={() => setShowAllCleaningAllocations(true)}
                    >
                      +{toBeAllocated.length - 3} more items
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          // ELEC tab: single full-width Awaiting Approval card with teal borders
          <div className="grid grid-cols-1 gap-6 -mt-2">
            <div
              className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}
              style={{ borderColor: elecBorderColor }}
            >
              <div className="flex items-center space-x-3 mb-6">
                <Clock className="h-6 w-6 text-amber-400" />
                <h2 className="text-xl font-semibold tracking-tight">Awaiting Approval</h2>
                <span className="px-3 py-1 bg-amber-500/20 text-amber-400 rounded-full text-xs font-bold uppercase tracking-[0.3em]">
                  {pendingExtras.length}
                </span>
              </div>
              {pendingExtras.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle className="h-10 w-10 text-emerald-400 mx-auto mb-3" />
                  <p className={palette.subtle}>All extras approved</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {(showAllPendingExtras
                    ? pendingExtras
                    : pendingExtras.slice(0, 3)
                  ).map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => navigate(`/manager/job-details/${item.jobId}`)}
                      className={`p-4 rounded-xl hover:bg-white/5 transition-colors cursor-pointer border ${palette.border}`}
                      style={{ borderColor: elecBorderColor }}
                    >
                      <p className="font-medium mb-1">{item.address}</p>
                      <p className="text-sm text-amber-400 uppercase tracking-[0.2em]">
                        {item.codeCount} pending extra{item.codeCount !== 1 ? 's' : ''}
                      </p>
                    </div>
                  ))}
                  {!showAllPendingExtras && pendingExtras.length > 3 && (
                    <p
                      className={`text-center text-sm cursor-pointer uppercase tracking-[0.3em] ${palette.subtle}`}
                      onClick={() => setShowAllPendingExtras(true)}
                    >
                      +{pendingExtras.length - 3} more items
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* -------- Upcoming Birthdays (BUILD tab only) -------- */}
        {activeTab === 'BUILD' && (
          <UpcomingBirthdaysWidget
            birthdays={upcomingBirthdays}
            palette={palette}
            isExpanded={birthdaysExpanded}
            onToggle={() => setBirthdaysExpanded((prev) => !prev)}
          />
        )}

        {/* -------- Team Type Filter Bar (BUILD only) -------- */}
        {activeTab === 'BUILD' && (
          <div className={`flex flex-wrap items-center gap-3 mt-2`}>
            {/* ORDER: RS MULTITRADER, ELECTRIC, CLEANING / DECS, CLEARANCE, SUBCONTRACTOR */}
            <FilterButton
              label="RS MULTITRADER"
              active={teamTypeFilter === 'RS MULTITRADER'}
              onClick={() =>
                setTeamTypeFilter((prev) => (prev === 'RS MULTITRADER' ? null : 'RS MULTITRADER'))
              }
            />
            <FilterButton
              label="ELECTRIC"
              active={teamTypeFilter === 'ELECTRIC'}
              onClick={() =>
                setTeamTypeFilter((prev) => (prev === 'ELECTRIC' ? null : 'ELECTRIC'))
              }
            />
            <FilterButton
              label="CLEANING / DECS"
              active={teamTypeFilter === 'CLEANING / DECS'}
              onClick={() =>
                setTeamTypeFilter((prev) => (prev === 'CLEANING / DECS' ? null : 'CLEANING / DECS'))
              }
            />
            <FilterButton
              label="CLEARANCE"
              active={teamTypeFilter === 'CLEARANCE'}
              onClick={() =>
                setTeamTypeFilter((prev) => (prev === 'CLEARANCE' ? null : 'CLEARANCE'))
              }
            />
            <FilterButton
              label="SUBCONTRACTOR"
              active={teamTypeFilter === 'SUBCONTRACTOR'}
              onClick={() =>
                setTeamTypeFilter((prev) => (prev === 'SUBCONTRACTOR' ? null : 'SUBCONTRACTOR'))
              }
            />
            {teamTypeFilter && (
              <span className={`text-xs ${palette.subtle}`}>
                Showing: <span className="font-semibold">{teamTypeFilter}</span>
              </span>
            )}
          </div>
        )}

        {/* Daily Brief (BUILD shows filterable; ELEC already filtered to ELECTRIC teams & teal borders) */}
        <DailyBriefWidget
          date={new Date()}
          briefs={filteredBriefs}
          completionData={completionData}
          palette={palette}
          borderColor={elecBorderColor}
        />
      </section>
    </div>
  );
}

export default ManagerHome;