// src/pages/manager/Liveboard.tsx
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Maximize2,
  Minimize2,
  MoreVertical,
  X,
  Shield,
  Activity,
  TrendingUp,
  Building2,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';

import { Button } from '../../components/ui/Button';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import { supabase } from '../../lib/supabase';
import { calculateProgress } from '../../lib/calculateProgress';
import type { Database } from '../../lib/database.types';

/* -----------------------------
   Theme & Utilities (match UsersList/ManagerHome)
----------------------------- */
const STYLE_ID = 'manager-liveboard-animations';

const getRootTheme = () => {
  if (typeof document === 'undefined') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  const root = document.documentElement;
  if (root.classList.contains('dark')) return 'dark';
  if ((root as any).dataset?.theme === 'dark' || root.getAttribute('data-theme') === 'dark') return 'dark';
  if (root.classList.contains('light')) return 'light';
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
};

const useThemeSync = () => {
  const [theme, setTheme] = useState(getRootTheme());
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
      typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const onMedia = () => sync();
    media?.addEventListener('change', onMedia);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'hero-theme' || e.key === 'bento-theme') sync();
    };
    window.addEventListener('storage', onStorage);

    return () => {
      observer.disconnect();
      media?.removeEventListener('change', onMedia);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return theme;
};

/* -----------------------------
   Types
----------------------------- */
type LiveboardEntry = Database['public']['Tables']['liveboard']['Row'] & {
  teams: { team_name: string } | null;
  jobs: {
    address: string;
    end_date: string | null;
    surveyor: string | null;
    created_at: string | null;
    type: string | null;
  } | null;
};

export interface ExtendedLiveboardEntry extends LiveboardEntry {
  assigned_teams?: string[];
  progress: number;
  days: string; // Σ(trukme × quantity) minutes → days (8h) toFixed(2)
}

type TeamRow = Database['public']['Tables']['teams']['Row'];

export interface JobSorCode {
  id: string;
  sor_code: string;
  location: string;
  code_number: number;
}

export interface SorCodeAssignment {
  job_id: string;
  team_id: string | null;
  spec_id: string | null;
  teams?: { team_name: string } | null;
  sor_code: string;
}

interface ColumnDef {
  label: string;
  key: string;
  width: string;
  minWidth: string;
}

/* -----------------------------
   Helpers
----------------------------- */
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

// ADD THIS NEW FUNCTION HERE:
function getAddressColor(jobType?: string): string {
  const type = (jobType || '').toUpperCase();
  if (type === 'VOID') return 'text-red-400 hover:text-red-300';
  if (type === 'ELECTRIC') return 'text-[#66b2b2] hover:text-[#66b2b2]/80';
  if (type === 'OTHER_WORKS') return 'text-[#896deb] hover:text-[#896deb]/80';
  return 'text-red-400 hover:text-red-300'; // fallback
}


/* -----------------------------
   Shared UI pieces (palette)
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

/** EnhancedModal with solid black panel (no transparency) and darker overlay */
function EnhancedModal({
  isOpen,
  onClose,
  title,
  children,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-[9999] p-4">
      <div className="rounded-3xl w-full max-w-2xl max-h-[80vh] overflow-y-auto border border-white/10 bg-black shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-white/10">
          <h2 className="text-xl font-bold text-white">{title}</h2>
          <button onClick={onClose} className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors">
            <X size={20} />
          </button>
        </div>
        <div className="p-6 text-white">{children}</div>
      </div>
    </div>
  );
}

type FormRowProps = {
  label: string;
  type: 'text' | 'date';
  value: string;
  onChange: (v: string) => void;
  palette: any;
};
const FormRow: React.FC<FormRowProps> = ({ label, type, value, onChange, palette }) => (
  <div className="space-y-2">
    <label className="block text-sm font-medium">{label}</label>
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full p-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`}
    />
  </div>
);

/* Row for fullscreen animation */
function AnimatedTableRow({
  entry,
  onAddressClick,
  onTeamClick,
  getDaysOnSite,
  getDiffDays,
  isVisible = true,
  palette,
}: {
  entry: ExtendedLiveboardEntry;
  onAddressClick: () => void;
  onTeamClick: () => void;
  getDaysOnSite: (op?: string) => number | null;
  getDiffDays: (tcd?: string) => number | null;
  isVisible?: boolean;
  palette: any;
}) {
  const addr = entry.jobs?.address || 'N/A';
  const days = entry.days;
  const op = entry.op_start || 'N/A';
  const onSite = entry.op_start && getDaysOnSite(entry.op_start);
  const el = entry.el_cert || 'N/A';
  const asb = entry.asb || 'N/A';
  const cm = entry.comp_em || 'N/A';
  const st = entry.status || 'N/A';
  const br = entry.brief || 'N/A';
  const sv = entry.jobs?.surveyor || 'N/A';
  const tcd = entry.jobs?.end_date ? new Date(entry.jobs.end_date).toISOString().slice(0, 10) : 'N/A';
  const diff = entry.jobs?.end_date && getDiffDays(entry.jobs.end_date);
  const prog = entry.progress;

  const progClr = prog === 100 ? 'text-emerald-400' : prog === 90 ? 'text-amber-400' : 'text-red-400';
  const diffClr = diff != null ? (diff < 0 ? 'text-red-400' : diff <= 3 ? 'text-amber-400' : 'text-emerald-400') : '';

  return (
    <tr
      className={`border-b ${palette.border} transition-all duration-500 text-xs ${isVisible ? '' : 'opacity-0 translate-y-4'}`}
      style={{ transitionProperty: 'opacity, transform' }}
    >
      <td
        className={`p-2 text-center cursor-pointer border-r ${palette.border} truncate hover:text-white`}
        onClick={onTeamClick}
        title={entry.assigned_teams?.join(', ') || 'N/A'}
      >
        {entry.assigned_teams?.join(', ') || 'N/A'}
      </td>
<td className={`p-2 text-center border-r ${palette.border}`}>
  <button onClick={onAddressClick} className={`${getAddressColor(entry.jobs?.type)} transition-colors truncate w-full`} title={addr}>
    {addr}
  </button>
</td>
      <td className={`p-2 text-center border-r ${palette.border}`}>{days}</td>
      <td className={`p-2 text-center border-r ${palette.border} cursor-pointer hover:text-white/80`} onClick={onTeamClick}>
        <div className="truncate" title={op}>
          {op}
        </div>
        {onSite != null && <div className="text-xs text-white/60">({onSite})</div>}
      </td>
      <td className={`p-2 text-center border-r ${palette.border} truncate cursor-pointer hover:text-white/80`} title={el} onClick={onTeamClick}>
        {el}
      </td>
      <td className={`p-2 text-center border-r ${palette.border} truncate cursor-pointer hover:text-white/80`} title={asb} onClick={onTeamClick}>
        {asb}
      </td>
      <td className={`p-2 text-center border-r ${palette.border} truncate`} title={cm}>
        {cm}
      </td>
      <td className={`p-2 text-center border-r ${palette.border} truncate`} title={st}>
        {st}
      </td>
      <td className={`p-2 text-center border-r ${palette.border} truncate`} title={br}>
        {br}
      </td>
      <td className={`p-2 text-center border-r ${palette.border} truncate`} title={sv}>
        {sv}
      </td>
      <td className={`p-2 text-center border-r ${palette.border}`}>
        <div className="truncate" title={tcd}>
          {tcd}
        </div>
        {diff != null && <div className={`${diffClr} text-xs`}>({diff})</div>}
      </td>
      <td className={`p-2 text-center border-r ${palette.border} ${progClr} font-medium`}>{prog}%</td>
    </tr>
  );
}

/* -----------------------------
   Component
----------------------------- */
export function Liveboard() {
  const navigate = useNavigate();
  const theme = useThemeSync();

  // palette (same scheme as UsersList/ManagerHome)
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

  // mount animation keyframes once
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

  // main state
  const [entries, setEntries] = useState<ExtendedLiveboardEntry[]>([]);
  const [teamsList, setTeamsList] = useState<TeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // sorting state
  const [sortKey, setSortKey] = useState<'teams' | 'days' | 'surveyor' | 'tcd' | 'newest'>('teams');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // animation state for full screen
  const [currentPage, setCurrentPage] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const animationIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const itemsPerPage = 8;

  // modal/action state
  const [selectedEntry, setSelectedEntry] = useState<ExtendedLiveboardEntry | null>(null);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // update form state
  const [updatedEntry, setUpdatedEntry] = useState<Partial<ExtendedLiveboardEntry>>({});
  const [updatedTCD, setUpdatedTCD] = useState<string>('');

  // SOR assignment state
  const [jobSorCodes, setJobSorCodes] = useState<JobSorCode[]>([]);
  const [teamSorAssignments, setTeamSorAssignments] = useState<Record<string, string[]>>({});
  const [collapsedTeams, setCollapsedTeams] = useState<Record<string, boolean>>({});

  // NEW: job type filter
  const [jobTypeFilter, setJobTypeFilter] = useState<'ALL' | 'VOID' | 'ELECTRIC' | 'OTHER_WORKS'>('ALL');

  // filter
  const filteredEntries = useMemo(() => {
    const term = searchTerm.toLowerCase();
    return entries.filter((e) => {
      const teams = (e.assigned_teams || []).join(' ').toLowerCase();
      const addr = (e.jobs?.address || '').toLowerCase();

      const matchesText = teams.includes(term) || addr.includes(term);

      if (jobTypeFilter === 'ALL') return matchesText;

      const jt = (e.jobs?.type || '').toUpperCase();
      return matchesText && jt === jobTypeFilter;
    });
  }, [entries, searchTerm, jobTypeFilter]);

  // sort
  const sortedEntries = useMemo(() => {
    const list = [...filteredEntries];
    const dir = sortDir === 'asc' ? 1 : -1;

    list.sort((a, b) => {
      const valA =
        sortKey === 'teams'
          ? (a.assigned_teams || []).join(', ')
          : sortKey === 'days'
          ? parseFloat(a.days || '0') || 0
          : sortKey === 'surveyor'
          ? (a.jobs?.surveyor || '')
          : sortKey === 'tcd'
          ? (a.jobs?.end_date ? +new Date(a.jobs.end_date) : 0)
          : sortKey === 'newest'
          ? (a.jobs?.created_at ? +new Date(a.jobs.created_at) : 0)
          : '';

      const valB =
        sortKey === 'teams'
          ? (b.assigned_teams || []).join(', ')
          : sortKey === 'days'
          ? parseFloat(b.days || '0') || 0
          : sortKey === 'surveyor'
          ? (b.jobs?.surveyor || '')
          : sortKey === 'tcd'
          ? (b.jobs?.end_date ? +new Date(b.jobs.end_date) : 0)
          : sortKey === 'newest'
          ? (b.jobs?.created_at ? +new Date(b.jobs.created_at) : 0)
          : '';

      if (valA < (valB as any)) return -1 * dir;
      if (valA > (valB as any)) return 1 * dir;
      return 0;
    });

    return list;
  }, [filteredEntries, sortKey, sortDir]);

  // responsive columns
  const columns: ColumnDef[] = [
    { label: 'Team(s)', key: 'teams', width: '12%', minWidth: '120px' },
    { label: 'Address', key: 'address', width: '15%', minWidth: '140px' },
    { label: 'Days', key: 'days', width: '6%', minWidth: '60px' },
    { label: 'OP START', key: 'op_start', width: '8%', minWidth: '80px' },
    { label: 'EL CERT', key: 'el_cert', width: '7%', minWidth: '70px' },
    { label: 'ASB', key: 'asb', width: '6%', minWidth: '60px' },
    { label: 'COMP EM', key: 'comp_em', width: '7%', minWidth: '70px' },
    { label: 'Status', key: 'status', width: '8%', minWidth: '80px' },
    { label: 'Brief', key: 'brief', width: '8%', minWidth: '80px' },
    { label: 'Surveyor', key: 'surveyor', width: '8%', minWidth: '80px' },
    { label: 'TCD', key: 'tcd', width: '7%', minWidth: '70px' },
    { label: '%', key: 'completion', width: '5%', minWidth: '50px' },
    ...(isFullScreen ? [] : [{ label: 'Actions', key: 'actions', width: '3%', minWidth: '40px' }]),
  ];

  /* -----------------------------
     Lifecycle
  ----------------------------- */
  useEffect(() => {
    fetchLiveboardData();
    fetchTeams();
    document.addEventListener('fullscreenchange', handleFullScreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullScreenChange);
  }, []);

  /* -----------------------------
     Full screen animation
  ----------------------------- */
  useEffect(() => {
    if (isFullScreen && sortedEntries.length > itemsPerPage) {
      animationIntervalRef.current = setInterval(() => {
        setIsAnimating(true);
        setTimeout(() => {
          const totalPages = Math.ceil(sortedEntries.length / itemsPerPage);
          setCurrentPage((prev) => (prev + 1) % totalPages);
          setIsAnimating(false);
        }, 500);
      }, 5000);
    } else {
      if (animationIntervalRef.current) {
        clearInterval(animationIntervalRef.current);
        animationIntervalRef.current = null;
      }
      setCurrentPage(0);
      setIsAnimating(false);
    }
    return () => {
      if (animationIntervalRef.current) clearInterval(animationIntervalRef.current);
    };
  }, [isFullScreen, sortedEntries.length]);

  /* -----------------------------
     Fetch data
  ----------------------------- */
  const fetchLiveboardData = async () => {
    try {
      setLoading(true);

      const { data: lbData, error: lbError } = await supabase
        .from('liveboard')
        .select(`
          id, job_id, team_id, op_start, el_cert, asb, comp_em,
          status, brief, progress, last_updated,
          teams:team_id ( team_name ),
          jobs:job_id ( address, end_date, surveyor, created_at, type )
        `)
        .order('last_updated', { ascending: false });

      if (lbError) throw lbError;

      async function fetchAssignedTeams(jobId: string): Promise<string[]> {
        const { data, error } = await supabase
          .from('sor_code_assignments')
          .select('teams ( team_name )')
          .eq('job_id', jobId);
        if (error || !data) return [];
        return Array.from(
          new Set(
            data
              .map((r) => r.teams?.team_name)
              .filter((n): n is string => Boolean(n))
          )
        );
      }

      const final: ExtendedLiveboardEntry[] = await Promise.all(
        (lbData || []).map(async (row) => {
          const assigned = await fetchAssignedTeams(row.job_id);
          const { completion: progress } = await calculateProgress(row.job_id);
          const days = await calculateDaysFromSpecs(row.job_id);
          return { ...row, assigned_teams: assigned, progress, days };
        })
      );

      setEntries(final);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch liveboard');
    } finally {
      setLoading(false);
    }
  };

  const fetchTeams = async () => {
    try {
      const { data, error } = await supabase.from('teams').select('*');
      if (error) throw error;
      setTeamsList(data || []);
    } catch (err) {
      console.error('Error fetching teams', err);
    }
  };

  /* -----------------------------
     Full-screen helpers
  ----------------------------- */
  const handleFullScreenChange = () => setIsFullScreen(Boolean(document.fullscreenElement));
  const toggleFullScreen = async () => {
    const el = document.getElementById('liveboard-table');
    if (!document.fullscreenElement && el) await el.requestFullscreen();
    else await document.exitFullscreen();
  };

  /* -----------------------------
     Context menu actions
  ----------------------------- */
  const handleActionClick = (entry: ExtendedLiveboardEntry) => {
    setSelectedEntry(entry);
    setShowActionMenu(true);
  };
  const handleViewJobDetails = () => {
    if (selectedEntry?.job_id) navigate(`/manager/job-details/${selectedEntry.job_id}`);
    setShowActionMenu(false);
  };
  const handleViewFileGenerator = () => {
    if (selectedEntry?.job_id) navigate(`/manager/jobs/${selectedEntry.job_id}/generate-files`);
    setShowActionMenu(false);
  };

  /* -----------------------------
     Update modal
  ----------------------------- */
  const handleOpenUpdateModal = (entryParam?: ExtendedLiveboardEntry) => {
    const entry = entryParam || selectedEntry;
    if (!entry) return;

    setSelectedEntry(entry);
    setUpdatedEntry({
      ...entry,
      op_start: entry.op_start || '',
      el_cert: entry.el_cert || '',
      asb: entry.asb || '',
      comp_em: entry.comp_em || '',
      status: entry.status || '',
      brief: entry.brief || '',
      surveyor: entry.jobs?.surveyor || '',
    });
    setUpdatedTCD(entry.jobs?.end_date ? new Date(entry.jobs.end_date).toISOString().slice(0, 10) : '');

    loadJobSorCodes(entry.job_id);
    loadTeamSorAssignments(entry.job_id);
    setCollapsedTeams({});
    setShowActionMenu(false);
    setShowUpdateModal(true);
  };

  /* -----------------------------
     Delete modal
  ----------------------------- */
  const handleOpenDeleteModal = () => {
    setShowActionMenu(false);
    setShowDeleteModal(true);
  };

  const handleRemoveJob = async () => {
    if (!selectedEntry) return;
    try {
      const { error } = await supabase.from('liveboard').delete().eq('id', selectedEntry.id);
      if (error) throw error;
      await fetchLiveboardData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove job');
    } finally {
      setShowDeleteModal(false);
      setSelectedEntry(null);
    }
  };

  /* -----------------------------
     SOR helpers
  ----------------------------- */
  const loadJobSorCodes = async (jobId: string) => {
    const { data, error } = await supabase
      .from('specification')
      .select('id, sor_code, location, code_number, code_omitted')
      .eq('job_id', jobId);
    if (error) console.error(error);
    const usable = (data || []).filter((row) => row.code_omitted !== 'O');
    setJobSorCodes(usable);
  };

  const loadTeamSorAssignments = async (jobId: string) => {
    const { data, error } = await supabase.from('sor_code_assignments').select('team_id, spec_id').eq('job_id', jobId);
    if (error) {
      console.error(error);
      return;
    }
    const map: Record<string, string[]> = {};
    data?.forEach((r) => {
      if (!r.team_id || !r.spec_id) return;
      map[r.team_id] ||= [];
      map[r.team_id].push(r.spec_id);
    });
    setTeamSorAssignments(map);
  };

  /* -----------------------------
     Save changes
  ----------------------------- */
  const handleSaveChanges = async () => {
    if (!selectedEntry) return;
    const liveboardId = selectedEntry.id;
    let opStartToUpd = updatedEntry.op_start;

    const anyAssigned = Object.values(teamSorAssignments).some((s) => s.length > 0);
    if ((!selectedEntry.op_start || selectedEntry.op_start === '') && anyAssigned)
      opStartToUpd = new Date().toISOString().slice(0, 10);

    try {
      // 1) liveboard
      const { error: updErr } = await supabase
        .from('liveboard')
        .update({
          asb: updatedEntry.asb,
          el_cert: updatedEntry.el_cert,
          comp_em: updatedEntry.comp_em,
          status: updatedEntry.status,
          brief: updatedEntry.brief,
          op_start: opStartToUpd,
        })
        .eq('id', liveboardId);
      if (updErr) throw updErr;

      // 2) jobs (end_date, surveyor, all_teams)
      if (selectedEntry.job_id) {
        const jobId = selectedEntry.job_id;
        const { data: jobData, error: fetchErr } = await supabase.from('jobs').select('all_teams').eq('id', jobId).single();
        if (fetchErr) throw fetchErr;

        const existing = jobData?.all_teams ? jobData.all_teams.split(',').map((t) => t.trim()) : [];
        const currentTeamIds = Object.entries(teamSorAssignments)
          .filter(([, arr]) => arr.length)
          .map(([id]) => id);
        const currentTeams = teamsList.filter((t) => currentTeamIds.includes(t.id)).map((t) => t.team_name);
        const merged = Array.from(new Set([...existing, ...currentTeams]));
        const allTeamsString = merged.join(', ');

        const { error: jobErr } = await supabase
          .from('jobs')
          .update({ end_date: updatedTCD, surveyor: updatedEntry.surveyor, all_teams: allTeamsString })
          .eq('id', jobId);
        if (jobErr) throw jobErr;
      }

      // 3) rebuild SOR assignments
      if (selectedEntry.job_id) {
        const jobId = selectedEntry.job_id;
        const { error: delErr } = await supabase.from('sor_code_assignments').delete().eq('job_id', jobId);
        if (delErr) throw delErr;

        const toInsert: { job_id: string; team_id: string; spec_id: string; sor_code: string }[] = [];
        Object.entries(teamSorAssignments).forEach(([teamId, specIds]) => {
          specIds.forEach((specId) => {
            const codeTxt = jobSorCodes.find((c) => c.id === specId)?.sor_code || '';
            toInsert.push({ job_id: jobId, team_id: teamId, spec_id: specId, sor_code: codeTxt });
          });
        });

        if (toInsert.length) {
          const { error: insErr } = await supabase.from('sor_code_assignments').insert(toInsert);
          if (insErr) throw insErr;
        }
      }

      await fetchLiveboardData();
      setShowUpdateModal(false);
      setSelectedEntry(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update');
    }
  };

  /* -----------------------------
     Misc helpers
  ----------------------------- */
  const getDaysOnSite = (op?: string) => (op ? Math.floor((Date.now() - +new Date(op)) / 86_400_000) : null);
  const getDiffDays = (tcd?: string) => (tcd ? Math.ceil((+new Date(tcd) - Date.now()) / 86_400_000) : null);

  /* -----------------------------
     Derived (NO hooks below this line that can be skipped)
  ----------------------------- */
  const totalJobs = sortedEntries.length;
  const completedJobs = sortedEntries.filter((e) => e.progress === 100).length;
  const inProgressJobs = totalJobs - completedJobs;

  // get entries for current page (no hooks to avoid order issues)
  const getCurrentPageEntries = () => {
    if (!isFullScreen || sortedEntries.length <= itemsPerPage) return sortedEntries;
    const startIndex = currentPage * itemsPerPage;
    return sortedEntries.slice(startIndex, startIndex + itemsPerPage);
  };
  const currentEntries = getCurrentPageEntries();
  const totalPages = Math.ceil(sortedEntries.length / itemsPerPage);

  /* -----------------------------
     Early branches
  ----------------------------- */
  if (loading) {
    return (
      <div className="min-h-screen p-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-center h-64">
            <div className="text-center space-y-4">
              <LoadingSpinner size="lg" />
              <p className={`${palette.subtle}`}>Loading liveboard...</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen p-6">
        <div className="max-w-7xl mx-auto">
          <div className="text-center p-4">
            <p className="text-red-500">Error: {error}</p>
            <Button onClick={fetchLiveboardData} className="mt-4">
              Retry
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* -----------------------------
     Render
  ----------------------------- */
  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <div className="max-w-7xl mx-auto space-y-8 px-6 py-10 lg:px-16 xl:px-24">
        {/* Header (matched to UsersList/ManagerHome style) */}
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}>
                  <Shield className="h-4 w-4" />
                  Live Operations Board
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 -mt-2">
          <StatsCard title="Total Jobs" value={totalJobs.toString()} icon={<Building2 className="h-6 w-6" />} palette={palette} />
          <StatsCard
            title="Completed"
            value={completedJobs.toString()}
            icon={<Activity className="h-6 w-6 text-emerald-400" />}
            trend={totalJobs > 0 ? `${Math.round((completedJobs / totalJobs) * 100)}% complete` : undefined}
            palette={palette}
          />
          <StatsCard title="In Progress" value={inProgressJobs.toString()} icon={<TrendingUp className="h-6 w-6 text-amber-400" />} palette={palette} />
        </div>

        {/* Main section */}
        <div className={`rounded-3xl border overflow-hidden ${palette.border} ${palette.card}`}>
          {/* Controls */}
          <div className={`flex items-center justify-between p-6 border-b ${palette.border}`}>
            <div className="flex items-center gap-3 flex-wrap">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Activity className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">Live Operations</h2>

              {/* NEW: Job Type filter (to the right of the title) */}
              <select
                value={jobTypeFilter}
                onChange={(e) => setJobTypeFilter(e.target.value as any)}
                className={`px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                title="Filter by job type"
              >
                <option className="text-black" value="ALL">ALL</option>
                <option className="text-black" value="VOID">VOID</option>
                <option className="text-black" value="ELECTRIC">ELECTRIC</option>
                <option className="text-black" value="OTHER_WORKS">OTHER WORKS</option>
              </select>

              {isFullScreen && totalPages > 1 && (
                <div className={`${palette.subtle} text-sm`}>Page {currentPage + 1} of {totalPages}</div>
              )}
            </div>

            <div className="flex items-center gap-3">
              {!isFullScreen && (
                <>
                  <select
                    value={sortKey}
                    onChange={(e) => setSortKey(e.target.value as any)}
                    className={`px-3 py-2 rounded-lg border ${palette.border} bg-transparent`}
                    title="Sort by"
                  >
                    <option className="text-black" value="teams">Teams</option>
                    <option className="text-black" value="days">Days</option>
                    <option className="text-black" value="surveyor">Surveyor</option>
                    <option className="text-black" value="newest">Newest</option>
                    {/* ADDED: TCD option placed after Newest */}
                    <option className="text-black" value="tcd">TCD</option>
                  </select>

                  <Button
                    variant="ghost"
                    onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
                    className="hover:bg-white/5"
                    leftIcon={sortDir === 'asc' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    title={`Sort direction: ${sortDir.toUpperCase()}`}
                  >
                    {sortDir.toUpperCase()}
                  </Button>
                </>
              )}

              {!isFullScreen && (
                <div className="relative">
                  <Search className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`} size={16} />
                  <input
                    type="text"
                    placeholder="Search..."
                    className={`pl-9 pr-4 py-2 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent w-56 text-current placeholder-white/60 dark:placeholder-white/60`}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
              )}

              {/* Icon-only fullscreen toggle (no text) */}
              <Button
                variant="ghost"
                onClick={toggleFullScreen}
                leftIcon={isFullScreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                className="hover:bg-white/5"
                title={isFullScreen ? 'Exit Full Screen' : 'Full Screen'}
              />
            </div>
          </div>

          {/* Table */}
          <div
            id="liveboard-table"
            className="overflow-hidden"
            style={{
              paddingTop: isFullScreen ? '10vh' : '0',
              maxHeight: isFullScreen ? '90vh' : '75vh',
              overflowY: 'auto',
            }}
          >
            <div className="overflow-x-auto">
              <table className="w-full table-fixed min-w-full">
                <thead className={`sticky top-0 backdrop-blur-sm z-10 ${palette.card}`}>
                  <tr className={`border-b ${palette.border}`}>
                    {columns.map((col) => (
                      <th
                        key={col.key}
                        className={`p-3 text-xs font-medium text-center border-r ${palette.border} last:border-r-0`}
                        style={{ width: col.width, minWidth: col.minWidth }}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {isFullScreen
                    ? currentEntries.map((entry) => (
                        <AnimatedTableRow
                          key={entry.id}
                          entry={entry}
                          onAddressClick={() => navigate(`/manager/job-details/${entry.job_id}`)}
                          onTeamClick={() => handleOpenUpdateModal(entry)}
                          getDaysOnSite={getDaysOnSite}
                          getDiffDays={getDiffDays}
                          isVisible={!isAnimating}
                          palette={palette}
                        />
                      ))
                    : sortedEntries.map((entry) => {
                        const addr = entry.jobs?.address || 'N/A';
                        const days = entry.days;
                        const op = entry.op_start || 'N/A';
                        const onSite = entry.op_start && getDaysOnSite(entry.op_start);
                        const el = entry.el_cert || 'N/A';
                        const asb = entry.asb || 'N/A';
                        const cm = entry.comp_em || 'N/A';
                        const st = entry.status || 'N/A';
                        const br = entry.brief || 'N/A';
                        const sv = entry.jobs?.surveyor || 'N/A';
                        const tcd = entry.jobs?.end_date ? new Date(entry.jobs.end_date).toISOString().slice(0, 10) : 'N/A';
                        const diff = entry.jobs?.end_date && getDiffDays(entry.jobs.end_date);
                        const prog = entry.progress;
                        const progClr = prog === 100 ? 'text-emerald-400' : prog === 90 ? 'text-amber-400' : 'text-red-400';
                        const diffClr = diff != null ? (diff < 0 ? 'text-red-400' : diff <= 3 ? 'text-amber-400' : 'text-emerald-400') : '';

                        return (
                          <tr className={`border-b ${palette.border} text-xs`} key={entry.id}>
                            <td
                              className={`p-2 text-center cursor-pointer border-r ${palette.border} truncate hover:text-white`}
                              onClick={() => handleOpenUpdateModal(entry)}
                              title={entry.assigned_teams?.join(', ') || 'N/A'}
                            >
                              {entry.assigned_teams?.join(', ') || 'N/A'}
                            </td>

<td className={`p-2 text-center border-r ${palette.border}`}>
  <button
    onClick={() => navigate(`/manager/job-details/${entry.job_id}`)}
    className={`${getAddressColor(entry.jobs?.type)} transition-colors truncate w-full`}
    title={addr}
  >
    {addr}
  </button>
</td>

                            <td className={`p-2 text-center border-r ${palette.border}`}>{days}</td>

                            <td
                              className={`p-2 text-center border-r ${palette.border} cursor-pointer hover:text-white/80`}
                              onClick={() => handleOpenUpdateModal(entry)}
                            >
                              <div className="truncate" title={op}>
                                {op}
                              </div>
                              {isFullScreen && onSite != null && <div className="text-xs text-white/60">({onSite})</div>}
                            </td>

                            <td
                              className={`p-2 text-center border-r ${palette.border} truncate cursor-pointer hover:text-white/80`}
                              title={el}
                              onClick={() => handleOpenUpdateModal(entry)}
                            >
                              {el}
                            </td>

                            <td
                              className={`p-2 text-center border-r ${palette.border} truncate cursor-pointer hover:text-white/80`}
                              title={asb}
                              onClick={() => handleOpenUpdateModal(entry)}
                            >
                              {asb}
                            </td>

                            <td
                              className={`p-2 text-center border-r ${palette.border} truncate cursor-pointer hover:text-white/80`}
                              title={cm}
                              onClick={() => handleOpenUpdateModal(entry)}
                            >
                              {cm}
                            </td>

                            <td
                              className={`p-2 text-center border-r ${palette.border} truncate cursor-pointer hover:text-white/80`}
                              title={st}
                              onClick={() => handleOpenUpdateModal(entry)}
                            >
                              {st}
                            </td>

                            <td
                              className={`p-2 text-center border-r ${palette.border} truncate cursor-pointer hover:text-white/80`}
                              title={br}
                              onClick={() => handleOpenUpdateModal(entry)}
                            >
                              {br}
                            </td>

                            <td
                              className={`p-2 text-center border-r ${palette.border} truncate cursor-pointer hover:text-white/80`}
                              title={sv}
                              onClick={() => handleOpenUpdateModal(entry)}
                            >
                              {sv}
                            </td>

                            <td
                              className={`p-2 text-center border-r ${palette.border} cursor-pointer hover:text-white/80`}
                              onClick={() => handleOpenUpdateModal(entry)}
                            >
                              <div className="truncate" title={tcd}>
                                {tcd}
                              </div>
                              {isFullScreen && diff != null && <div className={`${diffClr} text-xs`}>({diff})</div>}
                            </td>

                            <td className={`p-2 text-center border-r ${palette.border} ${progClr} font-medium`}>{prog}%</td>

                            {!isFullScreen && (
                              <td className="p-2 text-center relative">
                                <MoreVertical
                                  size={14}
                                  className="cursor-pointer mx-auto opacity-80 hover:opacity-100"
                                  onClick={() => handleActionClick(entry)}
                                />
                              </td>
                            )}
                          </tr>
                        );
                      })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Action menu */}
        {showActionMenu && selectedEntry && (
          <EnhancedModal isOpen={showActionMenu} onClose={() => setShowActionMenu(false)} title="Job Actions">
            <div className="space-y-3">
              <button onClick={handleViewJobDetails} className="w-full text-left px-4 py-3 rounded-lg hover:bg-white/10 transition">
                View Job Details
              </button>
              <button onClick={() => handleOpenUpdateModal()} className="w-full text-left px-4 py-3 rounded-lg hover:bg-white/10 transition">
                Update Liveboard
              </button>
              <button onClick={handleViewFileGenerator} className="w-full text-left px-4 py-3 rounded-lg hover:bg-white/10 transition">
                View File Generator
              </button>
              <button onClick={handleOpenDeleteModal} className="w-full text-left px-4 py-3 rounded-lg hover:bg-white/10 transition text-red-400">
                Remove Job
              </button>
            </div>
          </EnhancedModal>
        )}

        {/* Update modal (solid black background) */}
        {showUpdateModal && selectedEntry && (
          <EnhancedModal isOpen={showUpdateModal} onClose={() => setShowUpdateModal(false)} title="Update Liveboard Entry">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormRow label="OP START" type="date" value={updatedEntry.op_start || ''} onChange={(v) => setUpdatedEntry((e) => ({ ...e, op_start: v }))} palette={palette} />
              <FormRow label="EL CERT" type="text" value={updatedEntry.el_cert || ''} onChange={(v) => setUpdatedEntry((e) => ({ ...e, el_cert: v }))} palette={palette} />
              <FormRow label="ASB" type="text" value={updatedEntry.asb || ''} onChange={(v) => setUpdatedEntry((e) => ({ ...e, asb: v }))} palette={palette} />
              <FormRow label="COMP EM" type="text" value={updatedEntry.comp_em || ''} onChange={(v) => setUpdatedEntry((e) => ({ ...e, comp_em: v }))} palette={palette} />
              <FormRow label="Status" type="text" value={updatedEntry.status || ''} onChange={(v) => setUpdatedEntry((e) => ({ ...e, status: v }))} palette={palette} />
              <FormRow label="Brief" type="text" value={updatedEntry.brief || ''} onChange={(v) => setUpdatedEntry((e) => ({ ...e, brief: v }))} palette={palette} />
              <FormRow label="Surveyor" type="text" value={updatedEntry.surveyor || ''} onChange={(v) => setUpdatedEntry((e) => ({ ...e, surveyor: v }))} palette={palette} />
              <FormRow label="TCD" type="date" value={updatedTCD} onChange={setUpdatedTCD} palette={palette} />
            </div>

            {/* SOR assignments */}
            <div className="mt-6">
              <p className={`text-sm ${palette.subtle} mb-4`}>
                Click a team to expand/collapse, then select which SOR codes the team will handle.
              </p>
              <div className={`border ${palette.border} rounded-lg p-4 bg-black/40 max-h-60 overflow-y-auto`}>
                {teamsList.map((team) => {
                  const assigned = teamSorAssignments[team.id] || [];
                  const collapsed = collapsedTeams[team.id] === true;
                  const allSelected = jobSorCodes.length > 0 && assigned.length === jobSorCodes.length;

                  return (
                    <div key={team.id} className={`my-3 p-3 border ${palette.border} rounded-lg bg-black/30`}>
                      <button
                        type="button"
                        onClick={() => setCollapsedTeams((c) => ({ ...c, [team.id]: !c[team.id] }))}
                        className="w-full flex items-center justify-between font-semibold hover:text-white/80 transition-colors"
                      >
                        <span>{team.team_name}</span>
                        <span>{collapsed ? '[-]' : '[+]'}</span>
                      </button>

                      {collapsed && (
                        <div className="pl-4 mt-3">
                          {jobSorCodes.length === 0 ? (
                            <p className={`text-sm ${palette.subtle}`}>No SOR codes found for this job.</p>
                          ) : (
                            <>
                              <div className="flex items-center space-x-2 py-2">
                                <input
                                  type="checkbox"
                                  checked={allSelected}
                                  onChange={() => {
                                    const current = teamSorAssignments[team.id] || [];
                                    const all = jobSorCodes.map((c) => c.id);
                                    setTeamSorAssignments((prev) => ({
                                      ...prev,
                                      [team.id]: current.length === all.length ? [] : all,
                                    }));
                                  }}
                                  className="h-4 w-4 accent-current"
                                />
                                <label>Select All</label>
                              </div>

                              {[...jobSorCodes]
                                .sort((a, b) => (a.code_number ?? 0) - (b.code_number ?? 0))
                                .map((code) => (
                                  <div key={code.id} className="flex items-center space-x-2 py-1">
                                    <input
                                      type="checkbox"
                                      checked={assigned.includes(code.id)}
                                      onChange={() => {
                                        setTeamSorAssignments((prev) => {
                                          const cur = prev[team.id] || [];
                                          return {
                                            ...prev,
                                            [team.id]: cur.includes(code.id) ? cur.filter((i) => i !== code.id) : [...cur, code.id],
                                          };
                                        });
                                      }}
                                      className="h-4 w-4 accent-current"
                                    />
                                    <label className="text-sm">
                                      {code.code_number} - {code.sor_code} – {code.location}
                                    </label>
                                  </div>
                                ))}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end space-x-3 mt-6">
              <Button variant="ghost" onClick={() => setShowUpdateModal(false)} className="hover:bg-white/10">
                Cancel
              </Button>
              <Button variant="primary" onClick={handleSaveChanges}>
                Confirm Changes
              </Button>
            </div>
          </EnhancedModal>
        )}

        {/* Delete confirm (solid black) */}
        {showDeleteModal && selectedEntry && (
          <EnhancedModal isOpen={showDeleteModal} onClose={() => setShowDeleteModal(false)} title="Confirm Removal">
            <div className="space-y-4">
              <p>Are you sure you want to remove this job from Liveboard?</p>
              <div className="flex justify-end space-x-3 pt-4">
                <Button variant="ghost" onClick={() => setShowDeleteModal(false)} className="hover:bg-white/10">
                  Cancel
                </Button>
                <Button variant="primary" onClick={handleRemoveJob} className="bg-red-600 hover:bg-red-700">
                  Confirm
                </Button>
              </div>
            </div>
          </EnhancedModal>
        )}
      </div>
    </div>
  );
}

export default Liveboard;
