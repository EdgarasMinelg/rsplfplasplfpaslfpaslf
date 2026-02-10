// src/pages/manager/UsersList.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  MoreVertical,
  Trash2,
  Edit,
  UserPlus,
  UserMinus,
  AlertCircle,
  Users,
  Shield,
  Building2,
  Activity,
  TrendingUp,
  X,
  Crown,
  Info,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase, supabaseAdmin } from '../../lib/supabase';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';
import type { Database } from '../../lib/database.types';

type User = Database['public']['Tables']['users']['Row'];
type Team = Database['public']['Tables']['teams']['Row'];

const STYLE_ID = "manager-users-animations";

/* ---------------------------------------------
   Team type constants (ORDERED as requested)
   - RS MULTITRADER
   - ELECTRIC
   - CLEANING / DECS
   - CLEARANCE
   - SUBCONTRACTOR
--------------------------------------------- */
const TEAM_TYPE_OPTIONS = [
  { value: 'RS MULTITRADER', label: 'RS MULTITRADER' },
  { value: 'ELECTRIC', label: 'ELECTRIC' },
  { value: 'CLEANING / DECS', label: 'CLEANING / DECS' },
  { value: 'CLEARANCE', label: 'CLEARANCE' },
  { value: 'SUBCONTRACTOR', label: 'SUBCONTRACTOR' },
] as const;
type TeamType = typeof TEAM_TYPE_OPTIONS[number]['value'];

/* -----------------------------
   Theme & Utilities (match ManagerHome)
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
   Helper: Calculate Age from Date of Birth
----------------------------- */
const calculateAge = (dateOfBirth: string | null): number | null => {
  if (!dateOfBirth) return null;
  const today = new Date();
  const birthDate = new Date(dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
};

/* -----------------------------
   Helper: Format Date for Display
----------------------------- */
const formatDateForDisplay = (dateString: string | null): string => {
  if (!dateString) return 'N/A';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

/* -----------------------------
   Shared UI: Stats Card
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
        <div className="p-3 rounded-xl bg-white/5">
          {icon}
        </div>
      </div>
    </div>
  );
}

/* -----------------------------
   Enhanced Modal (solid black popup background)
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
      {/* Solid black card instead of translucent */}
      <div className={`rounded-3xl w-full max-w-md border ${palette.border} bg-black text-white`}>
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
   User Info Modal (read-only)
----------------------------- */
function UserInfoModal({
  isOpen,
  onClose,
  user,
  team,
  palette,
}: {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  team: Team | undefined;
  palette: any;
}) {
  if (!isOpen || !user) return null;

  const age = calculateAge(user.date_of_birth);
  const isManager = user.role === 'manager';

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4">
      <div className={`rounded-3xl w-full max-w-md border ${palette.border} bg-black text-white`}>
        <div className={`flex items-center justify-between p-6 border-b ${palette.border}`}>
          <h2 className="text-xl font-bold">User Information</h2>
          <button
            onClick={onClose}
            className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-6 space-y-4">
          {/* User Icon */}
          <div className="flex justify-center mb-4">
            <div className={`p-4 rounded-xl ${isManager ? 'bg-amber-500/15' : 'bg-blue-500/15'}`}>
              {isManager ? (
                <Crown className="h-10 w-10 text-amber-400" />
              ) : (
                <Users className="h-10 w-10 text-blue-400" />
              )}
            </div>
          </div>

          {/* Info Fields */}
          <div className="space-y-3">
            <div className="flex items-center justify-between py-2 border-b border-white/10">
              <span className={`text-sm ${palette.subtle}`}>Name</span>
              <span className="text-sm font-medium">{user.name || 'N/A'}</span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-white/10">
              <span className={`text-sm ${palette.subtle}`}>Role</span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-medium border ${
                  isManager
                    ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                    : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                }`}
              >
                {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
              </span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-white/10">
              <span className={`text-sm ${palette.subtle}`}>Team</span>
              <span className="text-sm font-medium">{team ? team.team_name : 'Not Assigned'}</span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-white/10">
              <span className={`text-sm ${palette.subtle}`}>Email</span>
              <span className="text-sm font-medium break-all">{user.email}</span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-white/10">
              <span className={`text-sm ${palette.subtle}`}>Birthday</span>
              <span className="text-sm font-medium">{formatDateForDisplay(user.date_of_birth)}</span>
            </div>

            <div className="flex items-center justify-between py-2">
              <span className={`text-sm ${palette.subtle}`}>Age</span>
              <span className="text-sm font-medium">{age !== null ? `${age} years` : 'N/A'}</span>
            </div>
          </div>

          {/* Close Button */}
          <div className="flex justify-end pt-4">
            <Button
              variant="ghost"
              onClick={onClose}
              className="hover:bg-white/5"
            >
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -----------------------------
   Confirmation Modal (black)
----------------------------- */
function ConfirmModal({
  isOpen,
  title = "Are you sure?",
  message = "Are you sure you want to do this?",
  confirmText = "Yes",
  cancelText = "No",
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
   User & Team Cards (palette)
----------------------------- */
function UserCard({
  user,
  teams,
  onEdit,
  onDelete,
  palette,
}: {
  user: User;
  teams: Team[];
  onEdit: () => void;
  onDelete: () => void;
  palette: any;
}) {
  const team = teams.find((t) => t.id === user.team_id);
  const isManager = user.role === 'manager';

  return (
    <div className={`rounded-2xl p-6 border transition hover:shadow-lg group ${palette.border} ${palette.card}`}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className={`p-3 rounded-xl flex-shrink-0 ${isManager ? 'bg-amber-500/15' : 'bg-blue-500/15'}`}>
            {isManager ? (
              <Crown className="h-6 w-6 text-amber-400" />
            ) : (
              <Users className="h-6 w-6 text-blue-400" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold truncate">{user.name || 'N/A'}</h3>
            <p className={`text-sm break-words ${palette.subtle}`}>{user.email}</p>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Role</span>
          <span
            className={`px-3 py-1 rounded-full text-xs font-medium border ${
              isManager
                ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
            }`}
          >
            {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Team</span>
          <span className="text-sm truncate ml-2">
            {team ? team.team_name : 'Not Assigned'}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Joined</span>
          <span className={`text-sm ${palette.subtle}`}>
            {user.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}
          </span>
        </div>
      </div>

      <div className={`flex space-x-2 mt-6 pt-4 border-t ${palette.border}`}>
        <Button
          variant="ghost"
          size="sm"
          onClick={onEdit}
          className="flex-1 hover:bg-white/5"
          leftIcon={<Edit size={16} />}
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

function TeamCard({
  team,
  users,
  onEdit,
  onDelete,
  palette,
}: {
  team: Team;
  users: User[];
  onEdit: () => void;
  onDelete: () => void;
  palette: any;
}) {
  const teamUsers = users.filter((user) => user.team_id === team.id);

  return (
    <div className={`rounded-2xl p-6 border transition hover:shadow-lg group ${palette.border} ${palette.card}`}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className="p-3 rounded-xl bg-white/5 flex-shrink-0">
            <Building2 className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold truncate">{team.team_name}</h3>

            {/* Type row */}
            <p className={`text-sm break-words ${palette.subtle}`}>
              {team.team_type ? `Type: ${team.team_type}` : 'Type: N/A'}
            </p>

            {/* Vehicle row */}
            <p className={`text-sm break-words ${palette.subtle}`}>
              {team.vehicle_number_plate ? `Vehicle: ${team.vehicle_number_plate}` : 'No vehicle assigned'}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Members</span>
          <span className="px-3 py-1 rounded-full text-xs border bg-white/5">
            {teamUsers.length} operative{teamUsers.length !== 1 ? 's' : ''}
          </span>
        </div>

        {teamUsers.length > 0 && (
          <div className="space-y-2">
            <span className={`text-sm ${palette.subtle}`}>Team Members:</span>
            <div className="space-y-1">
              {teamUsers.slice(0, 3).map((user) => (
                <div key={user.id} className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-white/60 rounded-full flex-shrink-0"></div>
                  <span className="text-sm truncate">{user.name || user.email}</span>
                </div>
              ))}
              {teamUsers.length > 3 && (
                <p className={`text-xs ml-4 ${palette.subtle}`}>
                  +{teamUsers.length - 3} more members
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      <div className={`flex space-x-2 mt-6 pt-4 border-t ${palette.border}`}>
        <Button
          variant="ghost"
          size="sm"
          onClick={onEdit}
          className="flex-1 hover:bg-white/5"
          leftIcon={<Edit size={16} />}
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
   Form Inputs (palette)
----------------------------- */
function FormInput({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  required = false,
  palette,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  palette: any;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`}
      />
    </div>
  );
}

function FormSelect({
  label,
  value,
  onChange,
  options,
  required = false,
  palette,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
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
        value={value}
        onChange={(e) => onChange(e.target.value)}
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

/* -----------------------------
   UsersList Page
----------------------------- */
export function UsersList() {
  const [theme] = useThemeSync();
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  const [users, setUsers] = useState<User[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modals / UI states
  const [showAddUser, setShowAddUser] = useState(false);
  const [showAddTeam, setShowAddTeam] = useState(false);
  const [showEditUser, setShowEditUser] = useState<User | null>(null);
  const [showEditTeam, setShowEditTeam] = useState<Team | null>(null);
  const [showUserInfo, setShowUserInfo] = useState<User | null>(null);

  // Confirmation modal state
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'delete-user' | 'delete-team';
    id: string;
    label?: string;
  } | null>(null);

  // Form states
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'operative' as 'manager' | 'operative',
    dateOfBirth: '',
  });

  const [teamForm, setTeamForm] = useState({
    name: '',
    vehiclePlate: '',
    teamType: 'RS MULTITRADER' as TeamType,
    operativeIds: [] as string[],
  });

  // Toggle to view deactivated users
  const [showDeletedUsers, setShowDeletedUsers] = useState(false);

  // edit password field
  const [newPassword, setNewPassword] = useState('');

  // Bulk selection
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false);

  // Messages
  const [searchTerm, setSearchTerm] = useState('');
  const [teamSearchTerm, setTeamSearchTerm] = useState('');
  const [showSuccessMessage, setShowSuccessMessage] = useState<string | null>(null);
  const [showErrorMessage, setShowErrorMessage] = useState<string | null>(null);

  // Pagination state for Users (Table only)
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 12;

  // Palette (match ManagerHome)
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

  /* Mount animations CSS once (match ManagerHome) */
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
    `;
    document.head.appendChild(style);
    return () => {
      style.remove();
    };
  }, []);

  /* Reveal on view (match ManagerHome) */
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

  /* Data & realtime */
  useEffect(() => {
    fetchUsers();
    fetchTeams();
    const cleanup = setupRealtimeSubscription();
    return () => {
      supabase.removeAllChannels();
      cleanup?.();
    };
  }, []);

  // refetch when search page reset
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  useEffect(() => {
    fetchUsers();
  }, [showDeletedUsers]);

  const setupRealtimeSubscription = () => {
    const channel = supabase
      .channel('users_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'users' }, () => {
        fetchUsers();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  // fetch active or deactivated based on toggle
  const fetchUsers = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('is_active', !showDeletedUsers ? true : false)
        .order('created_at', { ascending: false });
      if (error) throw error;

      setUsers(data || []);
      setLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      showError('Failed to fetch users');
      setLoading(false);
    }
  };

  const fetchTeams = async () => {
    try {
      const { data, error } = await supabase.from('teams').select('*').order('team_name');
      if (error) throw error;
      setTeams(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      showError('Failed to fetch teams');
    }
  };

  const resetUserForm = () => {
    setUserForm({
      name: '',
      email: '',
      password: '',
      role: 'operative',
      dateOfBirth: '',
    });
  };

  const resetTeamForm = () => {
    setTeamForm({
      name: '',
      vehiclePlate: '',
      teamType: 'RS MULTITRADER',
      operativeIds: [],
    });
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
        email: userForm.email,
        password: userForm.password,
        email_confirm: true,
        user_metadata: { role: userForm.role },
      });
      if (authError) throw authError;
      if (!authData.user) throw new Error('No user returned from auth signup');

      const { error: dbError } = await supabase.from('users').insert({
        id: authData.user.id,
        name: userForm.name,
        email: userForm.email,
        role: userForm.role,
        date_of_birth: userForm.dateOfBirth || null,
      });
      if (dbError) throw dbError;

      await fetchUsers();
      setShowAddUser(false);
      resetUserForm();
      showMessage('User added successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to add user');
    }
  };

  const handleEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEditUser) return;
    try {
      const { error } = await supabase
        .from('users')
        .update({
          name: userForm.name,
          email: userForm.email,
          role: userForm.role,
          date_of_birth: userForm.dateOfBirth || null,
        })
        .eq('id', showEditUser.id);
      if (error) throw error;

      // If a new password was provided, update it via admin API
      if (newPassword.trim().length > 0) {
        const { error: pwError } = await supabaseAdmin.auth.admin.updateUserById(showEditUser.id, {
          password: newPassword.trim(),
        });
        if (pwError) throw pwError;
      }

      await fetchUsers();
      setShowEditUser(null);
      resetUserForm();
      setNewPassword('');
      showMessage(newPassword.trim().length > 0 ? 'User updated and password changed!' : 'User updated successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update user');
    }
  };

  // soft delete instead of hard delete
  const handleRemoveUser = async (userId: string) => {
    try {
      const { error } = await supabase
        .from('users')
        .update({
          is_active: false,
          deleted_at: new Date().toISOString(),
        })
        .eq('id', userId);
      if (error) throw error;

      await fetchUsers();
      showMessage('User deactivated successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to deactivate user');
    }
  };

  // activate a deactivated user
  const handleActivateUser = async (userId: string) => {
    try {
      const { error } = await supabase
        .from('users')
        .update({
          is_active: true,
          deleted_at: null,
        })
        .eq('id', userId);
      if (error) throw error;

      await fetchUsers();
      showMessage('User activated successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to activate user');
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data: createdTeam, error: teamError } = await supabase
        .from('teams')
        .insert({
          team_name: teamForm.name,
          vehicle_number_plate: teamForm.vehiclePlate,
          team_type: teamForm.teamType,
        })
        .select()
        .single();
      if (teamError) throw teamError;

      if (createdTeam && teamForm.operativeIds.length > 0) {
        const { error: updateError } = await supabase
          .from('users')
          .update({ team_id: createdTeam.id })
          .in('id', teamForm.operativeIds);
        if (updateError) throw updateError;
      }

      await Promise.all([fetchUsers(), fetchTeams()]);
      setShowAddTeam(false);
      resetTeamForm();
      showMessage('Team created successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to create team');
    }
  };

  const handleEditTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEditTeam) return;
    try {
      const { error: updateTeamError } = await supabase
        .from('teams')
        .update({
          team_name: teamForm.name,
          vehicle_number_plate: teamForm.vehiclePlate,
          team_type: teamForm.teamType,
        })
        .eq('id', showEditTeam.id);
      if (updateTeamError) throw updateTeamError;

      const { error: clearError } = await supabase
        .from('users')
        .update({ team_id: null })
        .eq('team_id', showEditTeam.id);
      if (clearError) throw clearError;

      if (teamForm.operativeIds.length > 0) {
        const { error: assignError } = await supabase
          .from('users')
          .update({ team_id: showEditTeam.id })
          .in('id', teamForm.operativeIds);
        if (assignError) throw assignError;
      }

      await Promise.all([fetchUsers(), fetchTeams()]);
      setShowEditTeam(null);
      resetTeamForm();
      showMessage('Team updated successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update team');
    }
  };

  const handleRemoveTeam = async (teamId: string) => {
    try {
      await supabase.from('users').update({ team_id: null }).eq('team_id', teamId);
      const { error } = await supabase.from('teams').delete().eq('id', teamId);
      if (error) throw error;

      await Promise.all([fetchUsers(), fetchTeams()]);
      showMessage('Team removed successfully!');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to remove team');
    }
  };

  const handleBulkAssign = async (teamId: string | null) => {
    try {
      const { error } = await supabase
        .from('users')
        .update({ team_id: teamId })
        .in('id', selectedUsers);
      if (error) throw error;

      await fetchUsers();
      setSelectedUsers([]);
      setShowBulkAssignModal(false);

      if (teamId) {
        showMessage('Users assigned to team successfully!');
      } else {
        showMessage('Users removed from team successfully!');
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to assign/remove users');
    }
  };

  const showMessage = (message: string) => {
    setShowSuccessMessage(message);
    setTimeout(() => setShowSuccessMessage(null), 3000);
  };

  const showError = (message: string) => {
    setShowErrorMessage(message);
    setTimeout(() => setShowErrorMessage(null), 3000);
  };

  const openEditUser = (user: User) => {
    setUserForm({
      name: user.name || '',
      email: user.email,
      password: '',
      role: user.role as 'manager' | 'operative',
      dateOfBirth: user.date_of_birth || '',
    });
    setNewPassword(''); // reset edit password field
    setShowEditUser(user);
  };

  const openEditTeam = (team: Team) => {
    setTeamForm({
      name: team.team_name,
      vehiclePlate: team.vehicle_number_plate || '',
      teamType: (team.team_type as TeamType) || 'RS MULTITRADER',
      operativeIds: users
        .filter((u) => u.team_id === team.id)
        .map((u) => u.id),
    });
    setShowEditTeam(team);
  };

  // Filter users by search term
  const filteredUsers = users.filter((user) => {
    const term = searchTerm.toLowerCase();
    return (
      (user.name || '').toLowerCase().includes(term) ||
      user.email.toLowerCase().includes(term)
    );
  });

  // Sort filtered users by role so that managers appear first, then operatives
  const sortedUsers = [...filteredUsers].sort((a, b) => {
    if (a.role === b.role) return 0;
    return a.role === 'manager' ? -1 : 1;
  });

  // Pagination calculations
  const totalPages = Math.ceil(sortedUsers.length / rowsPerPage);
  const indexOfLastUser = currentPage * rowsPerPage;
  const indexOfFirstUser = indexOfLastUser - rowsPerPage;
  const currentUsers = sortedUsers.slice(indexOfFirstUser, indexOfLastUser);

  // Filter teams by name, vehicle plate, or team type
  const filteredTeams = teams.filter((team) => {
    const term = teamSearchTerm.toLowerCase();
    return (
      team.team_name.toLowerCase().includes(term) ||
      (team.vehicle_number_plate || '').toLowerCase().includes(term) ||
      (team.team_type || '').toLowerCase().includes(term)
    );
  });

  // Operatives only for bulk selection
  const availableOperatives = users.filter((user) => user.role === 'operative');

  // Calculate stats
  const totalUsers = users.length;
  const totalManagers = users.filter(u => u.role === 'manager').length;
  const totalOperatives = users.filter(u => u.role === 'operative').length;
  const totalTeams = teams.length;

  const countByType = (tt: TeamType) =>
    teams.filter(t => (t.team_type as TeamType) === tt).length;

  const rsTeams = countByType('RS MULTITRADER');
  const elecTeams = countByType('ELECTRIC');
  const cleaningTeams = countByType('CLEANING / DECS');
  const clearanceTeams = countByType('CLEARANCE');
  const subTeams = countByType('SUBCONTRACTOR');

  // Confirm helpers
  const confirmDeleteUser = (u: User) => {
    setConfirmAction({
      kind: 'delete-user',
      id: u.id,
      label: u.name || u.email,
    });
  };

  const confirmDeleteTeam = (t: Team) => {
    setConfirmAction({
      kind: 'delete-team',
      id: t.id,
      label: t.team_name,
    });
  };

  const performConfirmedAction = async () => {
    if (!confirmAction) return;
    const { kind, id } = confirmAction;
    setConfirmAction(null);
    if (kind === 'delete-user') {
      await handleRemoveUser(id);
    } else if (kind === 'delete-team') {
      await handleRemoveTeam(id);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className={`${palette.subtle}`}>Loading users...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center p-4">
        <p className="text-red-500">Error: {error}</p>
        <Button onClick={fetchUsers} className="mt-4">
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      {/* Success/Error Messages (viewport anchored) */}
      {showSuccessMessage && (
        <div className="fixed top-4 right-4 bg-emerald-500/10 text-emerald-400 p-4 rounded-lg shadow-lg z-[9998] border border-emerald-500/30">
          {showSuccessMessage}
        </div>
      )}
      {showErrorMessage && (
        <div className="fixed top-4 right-4 bg-red-500/10 text-red-400 p-4 rounded-lg shadow-lg z-[9998] border border-red-500/30">
          <div className="flex items-center space-x-2">
            <AlertCircle size={20} />
            <span>{showErrorMessage}</span>
          </div>
        </div>
      )}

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
                  User Management
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Users Section (TABLE ONLY) */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Users className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">Users</h2>

              {/* Toggle active/deactivated */}
              <Button
                variant="secondary"
                className="ml-2"
                onClick={() => setShowDeletedUsers((s) => !s)}
              >
                {showDeletedUsers ? 'View Active Users' : 'View Deactivated'}
              </Button>
            </div>
            <div className="flex items-center space-x-4 w-full lg:w-auto">
              <div className="relative w-full lg:w-80">
                <Search
                  className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`}
                  size={18}
                />
                <input
                  type="text"
                  placeholder={`Search ${showDeletedUsers ? 'deactivated ' : ''}users...`}
                  className={`pl-10 pr-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent w-full text-current placeholder-white/60 dark:placeholder-white/60`}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <Button
                variant="primary"
                onClick={() => {
                  resetUserForm();
                  setShowAddUser(true);
                }}
                leftIcon={<Plus size={18} />}
                className="w-auto"
              >
                Add User
              </Button>
            </div>
          </div>

          {/* Table View */}
          <div className="overflow-x-auto rounded-xl border mt-2 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className={`border-b ${palette.border} ${palette.accent}`}>
                  <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Name</th>
                  <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Email</th>
                  <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Role</th>
                  <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Team</th>
                  <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Joined</th>
                  <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Actions</th>
                </tr>
              </thead>
              <tbody>
                {currentUsers.map((user) => {
                  const team = teams.find((t) => t.id === user.team_id);
                  const isManager = user.role === 'manager';
                  return (
                    <tr
                      key={user.id}
                      className={`border-b ${palette.border} hover:bg-white/5 transition-colors`}
                    >
                      <td className="p-4 font-medium">{user.name || 'N/A'}</td>
                      <td className={`p-4 ${palette.subtle}`}>{user.email}</td>
                      <td className="p-4">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium border ${
                            isManager
                              ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                              : 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                          }`}
                        >
                          {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
                        </span>
                      </td>
                      <td className={`p-4 ${palette.subtle}`}>{team ? team.team_name : 'Not Assigned'}</td>
                      <td className={`p-4 ${palette.subtle}`}>
                        {user.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center space-x-2">
                          {/* Info Button */}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowUserInfo(user)}
                            className="hover:bg-white/5"
                            title="View Info"
                          >
                            <Info size={16} />
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditUser(user)}
                            className="hover:bg-white/5"
                          >
                            <Edit size={16} />
                          </Button>

                          {/* show Activate when viewing deactivated users, otherwise Deactivate */}
                          {showDeletedUsers ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleActivateUser(user.id)}
                              className="text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
                            >
                              <UserPlus size={16} />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => confirmDeleteUser(user)}
                              className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                            >
                              <Trash2 size={16} />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Empty State */}
          {currentUsers.length === 0 && (
            <div className="text-center py-12">
              <Users className="h-16 w-16 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">No {showDeletedUsers ? 'deactivated ' : ''}users found</h3>
              <p className={`${palette.subtle} mb-6`}>
                {searchTerm ? 'Try adjusting your search terms' : 'Get started by adding your first user'}
              </p>
              {!searchTerm && !showDeletedUsers && (
                <Button
                  variant="primary"
                  onClick={() => {
                    resetUserForm();
                    setShowAddUser(true);
                  }}
                  leftIcon={<Plus size={18} />}
                >
                  Add First User
                </Button>
              )}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center mt-8 space-x-2">
              {Array.from({ length: totalPages }, (_, index) => (
                <button
                  key={index + 1}
                  className={`px-4 py-2 rounded-lg transition-colors border ${palette.border} ${
                    currentPage === index + 1 ? 'bg-white/10' : 'hover:bg-white/5'
                  }`}
                  onClick={() => setCurrentPage(index + 1)}
                >
                  {index + 1}
                </button>
              ))}
            </div>
          )}

          {/* Bulk Actions */}
          {selectedUsers.length > 0 && (
            <div className={`mt-6 p-4 rounded-xl border ${palette.border} ${palette.card}`}>
              <div className="flex items-center justify-between">
                <span className="">{selectedUsers.length} users selected</span>
                <div className="space-x-2">
                  <Button
                    variant="secondary"
                    onClick={() => setShowBulkAssignModal(true)}
                    leftIcon={<UserPlus size={16} />}
                  >
                    Assign to Team
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => handleBulkAssign(null)}
                    leftIcon={<UserMinus size={16} />}
                  >
                    Remove from Team
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Teams Section */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Building2 className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">Teams</h2>
            </div>
            <div className="flex items-center space-x-4">
              <div className="relative">
                <Search
                  className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`}
                  size={18}
                />
                <input
                  type="text"
                  placeholder="Search teams..."
                  className={`pl-10 pr-4 py-2 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60`}
                  value={teamSearchTerm}
                  onChange={(e) => setTeamSearchTerm(e.target.value)}
                />
              </div>
              <Button
                variant="primary"
                onClick={() => {
                  resetTeamForm();
                  setShowAddTeam(true);
                }}
                leftIcon={<Plus size={18} />}
              >
                Create Team
              </Button>
            </div>
          </div>

          {/* Teams Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTeams.map((team) => (
              <TeamCard
                key={team.id}
                team={team}
                users={users}
                onEdit={() => openEditTeam(team)}
                onDelete={() => confirmDeleteTeam(team)}
                palette={palette}
              />
            ))}
          </div>
        </div>

        {/* ===== Summary Table (moved to bottom) ===== */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex items-center space-x-3 mb-6">
            <div className={`p-2 rounded-lg ${palette.accent}`}>
              <Activity className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold">Summary</h2>
          </div>

          <div className="overflow-x-auto rounded-xl border overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className={`border-b ${palette.border} ${palette.accent}`}>
                  <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Metric</th>
                  <th className="text-left p-4 font-semibold uppercase tracking-[0.25em] text-xs">Value</th>
                </tr>
              </thead>
              <tbody>
                <tr className={`border-b ${palette.border}`}>
                  <td className="p-4 flex items-center gap-2"><Users className="h-4 w-4" /> Total Users</td>
                  <td className="p-4 font-semibold">{totalUsers}</td>
                </tr>
                <tr className={`border-b ${palette.border}`}>
                  <td className="p-4 flex items-center gap-2"><Crown className="h-4 w-4 text-amber-400" /> Managers</td>
                  <td className="p-4 font-semibold">{totalManagers}</td>
                </tr>
                <tr className={`border-b ${palette.border}`}>
                  <td className="p-4 flex items-center gap-2"><Activity className="h-4 w-4 text-blue-400" /> Operatives</td>
                  <td className="p-4 font-semibold">{totalOperatives}</td>
                </tr>
                <tr className={`border-b ${palette.border}`}>
                  <td className="p-4 flex items-center gap-2"><Building2 className="h-4 w-4 text-emerald-400" /> Teams (Total)</td>
                  <td className="p-4 font-semibold">{totalTeams}</td>
                </tr>

                {/* Team breakdown in REQUIRED ORDER */}
                <tr className={`border-b ${palette.border}`}>
                  <td className="p-4 flex items-center gap-2"><Building2 className="h-4 w-4" /> RS MULTITRADER Teams</td>
                  <td className="p-4 font-semibold">{rsTeams}</td>
                </tr>
                <tr className={`border-b ${palette.border}`}>
                  <td className="p-4 flex items-center gap-2"><Building2 className="h-4 w-4" /> ELECTRIC Teams</td>
                  <td className="p-4 font-semibold">{elecTeams}</td>
                </tr>
                <tr className={`border-b ${palette.border}`}>
                  <td className="p-4 flex items-center gap-2"><Building2 className="h-4 w-4" /> CLEANING / DECS Teams</td>
                  <td className="p-4 font-semibold">{cleaningTeams}</td>
                </tr>
                <tr className={`border-b ${palette.border}`}>
                  <td className="p-4 flex items-center gap-2"><Building2 className="h-4 w-4" /> CLEARANCE Teams</td>
                  <td className="p-4 font-semibold">{clearanceTeams}</td>
                </tr>
                <tr>
                  <td className="p-4 flex items-center gap-2"><Building2 className="h-4 w-4" /> SUBCONTRACTOR Teams</td>
                  <td className="p-4 font-semibold">{subTeams}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        {/* ===== End Summary Table ===== */}
      </section>

      {/* Modals (outside animated section to prevent offset issues) */}
      <EnhancedModal
        isOpen={showAddUser}
        onClose={() => {
          setShowAddUser(false);
          resetUserForm();
        }}
        title="Add New User"
        palette={palette}
      >
        <form onSubmit={handleAddUser} className="space-y-4">
          <FormInput
            label="Name"
            value={userForm.name}
            onChange={(value) => setUserForm({ ...userForm, name: value })}
            placeholder="Enter full name"
            required
            palette={palette}
          />
          <FormInput
            label="Email"
            type="email"
            value={userForm.email}
            onChange={(value) => setUserForm({ ...userForm, email: value })}
            placeholder="Enter email address"
            required
            palette={palette}
          />
          <FormInput
            label="Password"
            type="password"
            value={userForm.password}
            onChange={(value) => setUserForm({ ...userForm, password: value })}
            placeholder="Enter password"
            required
            palette={palette}
          />
          <FormSelect
            label="Role"
            value={userForm.role}
            onChange={(value) => setUserForm({ ...userForm, role: value as 'manager' | 'operative' })}
            options={[
              { value: 'operative', label: 'Operative' },
              { value: 'manager', label: 'Manager' },
            ]}
            required
            palette={palette}
          />
          <FormInput
            label="Date of Birth"
            type="date"
            value={userForm.dateOfBirth}
            onChange={(value) => setUserForm({ ...userForm, dateOfBirth: value })}
            placeholder="Select date of birth"
            palette={palette}
          />
          <div className="flex justify-end space-x-3 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setShowAddUser(false);
                resetUserForm();
              }}
              className="hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Add User
            </Button>
          </div>
        </form>
      </EnhancedModal>

      <EnhancedModal
        isOpen={!!showEditUser}
        onClose={() => {
          setShowEditUser(null);
          resetUserForm();
          setNewPassword('');
        }}
        title="Edit User"
        palette={palette}
      >
        <form onSubmit={handleEditUser} className="space-y-4">
          <FormInput
            label="Name"
            value={userForm.name}
            onChange={(value) => setUserForm({ ...userForm, name: value })}
            placeholder="Enter full name"
            required
            palette={palette}
          />
          <FormInput
            label="Email"
            type="email"
            value={userForm.email}
            onChange={(value) => setUserForm({ ...userForm, email: value })}
            placeholder="Enter email address"
            required
            palette={palette}
          />
          <FormSelect
            label="Role"
            value={userForm.role}
            onChange={(value) => setUserForm({ ...userForm, role: value as 'manager' | 'operative' })}
            options={[
              { value: 'operative', label: 'Operative' },
              { value: 'manager', label: 'Manager' },
            ]}
            required
            palette={palette}
          />
          {/* Change password field (optional) */}
          <FormInput
            label="Change password to:"
            type="password"
            value={newPassword}
            onChange={(value) => setNewPassword(value)}
            placeholder="Leave blank to keep current password"
            palette={palette}
          />
          {/* Date of Birth field */}
          <FormInput
            label="Date of Birth"
            type="date"
            value={userForm.dateOfBirth}
            onChange={(value) => setUserForm({ ...userForm, dateOfBirth: value })}
            placeholder="Select date of birth"
            palette={palette}
          />
          <div className="flex justify-end space-x-3 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setShowEditUser(null);
                resetUserForm();
                setNewPassword('');
              }}
              className="hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Changes
            </Button>
          </div>
        </form>
      </EnhancedModal>

      {/* CREATE TEAM */}
      <EnhancedModal
        isOpen={showAddTeam}
        onClose={() => {
          setShowAddTeam(false);
          resetTeamForm();
        }}
        title="Create New Team"
        palette={palette}
      >
        <form onSubmit={handleAddTeam} className="space-y-4">
          <FormInput
            label="Team Name"
            value={teamForm.name}
            onChange={(value) => setTeamForm({ ...teamForm, name: value })}
            placeholder="Enter team name"
            required
            palette={palette}
          />
          <FormInput
            label="Vehicle Number Plate"
            value={teamForm.vehiclePlate}
            onChange={(value) => setTeamForm({ ...teamForm, vehiclePlate: value })}
            placeholder="Enter vehicle plate"
            palette={palette}
          />
          {/* Team Type select (ORDERED) */}
          <FormSelect
            label="Team Type"
            value={teamForm.teamType}
            onChange={(value) => setTeamForm({ ...teamForm, teamType: value as TeamType })}
            options={TEAM_TYPE_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
            required
            palette={palette}
          />
          <div className="space-y-2">
            <label className="block text-sm font-medium">Assign Operatives</label>
            <div className={`space-y-2 max-h-48 overflow-y-auto rounded-lg p-3 border ${palette.border} ${palette.card}`}>
              {availableOperatives.map((operative) => (
                <label key={operative.id} className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teamForm.operativeIds.includes(operative.id)}
                    onChange={(e) => {
                      const ids = e.target.checked
                        ? [...teamForm.operativeIds, operative.id]
                        : teamForm.operativeIds.filter((id) => id !== operative.id);
                      setTeamForm({ ...teamForm, operativeIds: ids });
                    }}
                    className="rounded border border-white/20 bg-transparent focus:ring-white/40"
                  />
                  <span className="text-sm">{operative.name || operative.email}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end space-x-3 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setShowAddTeam(false);
                resetTeamForm();
              }}
              className="hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Create Team
            </Button>
          </div>
        </form>
      </EnhancedModal>

      {/* EDIT TEAM */}
      <EnhancedModal
        isOpen={!!showEditTeam}
        onClose={() => {
          setShowEditTeam(null);
          resetTeamForm();
        }}
        title="Edit Team"
        palette={palette}
      >
        <form onSubmit={handleEditTeam} className="space-y-4">
          <FormInput
            label="Team Name"
            value={teamForm.name}
            onChange={(value) => setTeamForm({ ...teamForm, name: value })}
            placeholder="Enter team name"
            required
            palette={palette}
          />
          <FormInput
            label="Vehicle Number Plate"
            value={teamForm.vehiclePlate}
            onChange={(value) => setTeamForm({ ...teamForm, vehiclePlate: value })}
            placeholder="Enter vehicle plate"
            palette={palette}
          />
          {/* Team Type select (ORDERED) */}
          <FormSelect
            label="Team Type"
            value={teamForm.teamType}
            onChange={(value) => setTeamForm({ ...teamForm, teamType: value as TeamType })}
            options={TEAM_TYPE_OPTIONS.map(o => ({ value: o.value, label: o.label }))}
            required
            palette={palette}
          />
          <div className="space-y-2">
            <label className="block text-sm font-medium">Assign Operatives</label>
            <div className={`space-y-2 max-h-48 overflow-y-auto rounded-lg p-3 border ${palette.border} ${palette.card}`}>
              {availableOperatives.map((operative) => (
                <label key={operative.id} className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teamForm.operativeIds.includes(operative.id)}
                    onChange={(e) => {
                      const ids = e.target.checked
                        ? [...teamForm.operativeIds, operative.id]
                        : teamForm.operativeIds.filter((id) => id !== operative.id);
                      setTeamForm({ ...teamForm, operativeIds: ids });
                    }}
                    className="rounded border border-white/20 bg-transparent focus:ring-white/40"
                  />
                  <span className="text-sm">{operative.name || operative.email}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end space-x-3 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setShowEditTeam(null);
                resetTeamForm();
              }}
              className="hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Save Changes
            </Button>
          </div>
        </form>
      </EnhancedModal>

      <EnhancedModal
        isOpen={showBulkAssignModal}
        onClose={() => setShowBulkAssignModal(false)}
        title="Assign Users to Team"
        palette={palette}
      >
        <div className="space-y-4">
          <p className={`text-sm ${palette.subtle}`}>
            Select a team to assign {selectedUsers.length} users to:
          </p>
          <div className="space-y-2">
            {teams.map((team) => (
              <button
                key={team.id}
                className={`w-full p-4 text-left rounded-lg border transition-colors ${palette.border} ${palette.card} hover:bg-white/5`}
                onClick={() => handleBulkAssign(team.id)}
              >
                <p className="font-medium">{team.team_name}</p>
                <p className={`text-sm ${palette.subtle}`}>
                  Type: {team.team_type || 'N/A'} • Current Operatives: {users.filter((u) => u.team_id === team.id).length}
                </p>
              </button>
            ))}
          </div>
        </div>
      </EnhancedModal>

      {/* User Info Modal */}
      <UserInfoModal
        isOpen={!!showUserInfo}
        onClose={() => setShowUserInfo(null)}
        user={showUserInfo}
        team={showUserInfo ? teams.find((t) => t.id === showUserInfo.team_id) : undefined}
        palette={palette}
      />

      {/* Global Confirm Modal for delete actions */}
      <ConfirmModal
        isOpen={!!confirmAction}
        title="Are you sure?"
        message={
          confirmAction
            ? `Are you sure you want to delete ${
                confirmAction.kind === 'delete-user' ? 'this user' : 'this team'
              }${confirmAction.label ? `: "${confirmAction.label}"` : ''}?`
            : 'Are you sure you want to do this?'
        }
        confirmText="Yes"
        cancelText="No"
        onConfirm={performConfirmedAction}
        onCancel={() => setConfirmAction(null)}
        palette={palette}
      />
    </div>
  );
}

export default UsersList;