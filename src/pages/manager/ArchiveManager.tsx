// src/pages/manager/ArchiveManager.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Video,
  Trash2,
  ChevronDown,
  ChevronUp,
  Edit2,
  ExternalLink,
  Shield,
  AlertCircle,
  X,
} from "lucide-react";
import { createClient } from "@supabase/supabase-js";
import { Button } from "../../components/ui/Button";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";

const STYLE_ID = "manager-archive-animations";

/* ---------------------------------------------
   Team type constants
--------------------------------------------- */
const TEAM_TYPE_OPTIONS = [
  { value: "RS MULTITRADER", label: "RS MULTITRADER" },
  { value: "ELECTRIC", label: "ELECTRIC" },
  { value: "CLEANING / DECS", label: "CLEANING / DECS" },
  { value: "CLEARANCE", label: "CLEARANCE" },
  { value: "SUBCONTRACTOR", label: "SUBCONTRACTOR" },
] as const;

type TeamType = (typeof TEAM_TYPE_OPTIONS)[number]["value"];
const ALL_TEAM_TYPES: TeamType[] = TEAM_TYPE_OPTIONS.map((t) => t.value);

/* ---------------------------------------------
   Local Supabase client
--------------------------------------------- */
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const supabase = createClient(supabaseUrl ?? "", supabaseAnonKey ?? "");

/* ---------------------------------------------
   Types
--------------------------------------------- */
interface VideoSection {
  id: string;
  title: string;
  description: string | null;
  order_index: number;
  created_at: string;
  created_by?: string | null;

  /**
   * IMPORTANT (DENY LIST):
   * - null / [] => visible to everyone
   * - if a team type is present in who_can_view => that team CANNOT see the section
   */
  who_can_view?: TeamType[] | null;
}

interface VideoItem {
  id: string;
  section_id: string;
  title: string;
  description: string | null;
  video_url: string;
  order_index: number;
  created_at: string;
  created_by?: string | null;
}

/* ---------------------------------------------
   Helpers
--------------------------------------------- */
function getYouTubeVideoId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
    /youtube\.com\/shorts\/([^&\n?#]+)/,
  ];

  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match && match[1]) return match[1];
  }
  return null;
}

function isPublicSection(section: VideoSection): boolean {
  const blocked = (section.who_can_view || []).filter(Boolean);
  return blocked.length === 0;
}

/* -----------------------------
   Theme sync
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
      typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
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
   Shared UI: Enhanced Modal (black)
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
      <div className={`rounded-3xl w-full max-w-md border ${palette.border} bg-black text-white`}>
        <div className={`flex items-center justify-between p-5 sm:p-6 border-b ${palette.border}`}>
          <h2 className="text-lg sm:text-xl font-bold">{title}</h2>
          <button onClick={onClose} className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}>
            <X size={20} />
          </button>
        </div>
        <div className="p-5 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

/* -----------------------------
   Confirm Modal (black)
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
        <div className={`flex items-center justify-between p-5 sm:p-6 border-b ${palette.border}`}>
          <h2 className="text-lg sm:text-xl font-bold">{title}</h2>
          <button onClick={onCancel} className={`p-2 rounded-lg transition-colors ${palette.subtle} hover:bg-white/5`}>
            <X size={20} />
          </button>
        </div>
        <div className="p-5 sm:p-6 space-y-6">
          <p className="text-sm">{message}</p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={onCancel} className="hover:bg-white/5" type="button">
              {cancelText}
            </Button>
            <Button
              variant="primary"
              onClick={onConfirm}
              className="bg-red-600 hover:bg-red-500 text-white"
              type="button"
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

function FormTextarea({
  label,
  value,
  onChange,
  placeholder,
  required = false,
  palette,
  rows = 4,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  palette: any;
  rows?: number;
}) {
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium">
        {label} {required && <span className="text-red-400">*</span>}
      </label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        rows={rows}
        className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60 resize-none`}
      />
    </div>
  );
}

/* -----------------------------
   Who can view picker
   - UI shows: CHECKED = team CAN SEE the section
   - DB stores: who_can_view = teams that CANNOT SEE (deny list)
   - So UI value = CAN SEE list (complement of DB deny list)
----------------------------- */
function WhoCanViewPicker({
  mode,
  value,
  onModeChange,
  onChange,
  palette,
}: {
  mode: "public" | "restricted";
  value: TeamType[]; // teams that CAN SEE (UI)
  onModeChange: (m: "public" | "restricted") => void;
  onChange: (next: TeamType[]) => void;
  palette: any;
}) {
  const toggle = (teamType: TeamType, checked: boolean) => {
    const next = checked ? Array.from(new Set([...value, teamType])) : value.filter((t) => t !== teamType);
    onChange(next);
  };

  const selectAll = () => onChange([...ALL_TEAM_TYPES]);
  const clearAll = () => onChange([]);

  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium">Who can view</label>

      <div className={`rounded-lg border ${palette.border} ${palette.card} p-3 space-y-2`}>
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="radio"
            name="archive-visibility-mode"
            checked={mode === "public"}
            onChange={() => onModeChange("public")}
          />
          <span className="text-sm">Visible to everyone</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="radio"
            name="archive-visibility-mode"
            checked={mode === "restricted"}
            onChange={() => onModeChange("restricted")}
          />
          <span className="text-sm">Restricted to selected teams</span>
        </label>

        <p className={`text-xs ${palette.subtle}`}>Use “Restricted” if you want only the ticked team types to see this section.</p>
      </div>

      {mode === "restricted" && (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className={`text-xs ${palette.subtle}`}>Ticked teams will see it.</p>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={selectAll} className="hover:bg-white/5 px-3 py-1 text-xs">
                Select all
              </Button>
              <Button type="button" variant="ghost" onClick={clearAll} className="hover:bg-white/5 px-3 py-1 text-xs">
                Clear
              </Button>
            </div>
          </div>

          <div className={`space-y-2 max-h-48 overflow-y-auto rounded-lg p-3 border ${palette.border} ${palette.card}`}>
            {TEAM_TYPE_OPTIONS.map((opt) => (
              <label key={opt.value} className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={value.includes(opt.value)}
                  onChange={(e) => toggle(opt.value, e.target.checked)}
                  className="rounded border border-white/20 bg-transparent focus:ring-white/40"
                />
                <span className="text-sm">{opt.label}</span>
              </label>
            ))}
          </div>

          <p className={`text-xs ${palette.subtle}`}>If you clear all while Restricted, nobody will be allowed (saving will be blocked).</p>
        </>
      )}
    </div>
  );
}

/* -----------------------------
   ArchiveManager Page
----------------------------- */
export function ArchiveManager() {
  const [theme] = useThemeSync();
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  const [userId, setUserId] = useState<string | null>(null);

  const [sections, setSections] = useState<VideoSection[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const expandedInitRef = useRef(false);

  // Modals
  const [showSectionModal, setShowSectionModal] = useState(false);
  const [showVideoModal, setShowVideoModal] = useState(false);

  // Editing
  const [editingSection, setEditingSection] = useState<VideoSection | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);

  // Forms
  const [sectionForm, setSectionForm] = useState<{
    title: string;
    description: string;
    visibilityMode: "public" | "restricted";
    whoCanView: TeamType[]; // UI list = teams that CAN SEE
  }>({
    title: "",
    description: "",
    visibilityMode: "public",
    whoCanView: [...ALL_TEAM_TYPES],
  });

  const [videoForm, setVideoForm] = useState({ title: "", description: "", video_url: "" });

  // Messages
  const [showSuccessMessage, setShowSuccessMessage] = useState<string | null>(null);
  const [showErrorMessage, setShowErrorMessage] = useState<string | null>(null);

  // Busy
  const [saving, setSaving] = useState(false);

  // Confirm delete
  const [confirmAction, setConfirmAction] = useState<{
    kind: "delete-section" | "delete-video";
    id: string;
    label: string;
    sectionId?: string;
  } | null>(null);

  const envOk = useMemo(() => Boolean(supabaseUrl && supabaseAnonKey), []);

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

  /* Mount animations CSS once */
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

  /* Reveal on view */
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

  const showMessage = (message: string) => {
    setShowSuccessMessage(message);
    setTimeout(() => setShowSuccessMessage(null), 3000);
  };

  const showError = (message: string) => {
    setShowErrorMessage(message);
    setTimeout(() => setShowErrorMessage(null), 3500);
  };

  function getVideosForSection(sectionId: string) {
    return videos.filter((v) => v.section_id === sectionId);
  }

  function toggleSection(sectionId: string) {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }

  function openAddSection() {
    setSectionForm({
      title: "",
      description: "",
      visibilityMode: "public",
      whoCanView: [...ALL_TEAM_TYPES], // everyone can see
    });
    setEditingSection(null);
    setShowSectionModal(true);
  }

  function openEditSection(section: VideoSection) {
    const blocked = (section.who_can_view || []).filter(Boolean) as TeamType[]; // teams that CANNOT see
    const restricted = blocked.length > 0;

    const canSee = restricted ? ALL_TEAM_TYPES.filter((t) => !blocked.includes(t)) : [...ALL_TEAM_TYPES];

    setSectionForm({
      title: section.title,
      description: section.description || "",
      visibilityMode: restricted ? "restricted" : "public",
      whoCanView: canSee,
    });

    setEditingSection(section);
    setShowSectionModal(true);
  }

  function openAddVideo(sectionId: string) {
    setVideoForm({ title: "", description: "", video_url: "" });
    setSelectedSectionId(sectionId);
    setShowVideoModal(true);
  }

  async function fetchData(opts?: { silent?: boolean }) {
    const silent = Boolean(opts?.silent);

    if (!silent) setLoading(true);

    try {
      if (!envOk) {
        setSections([]);
        setVideos([]);
        showError("Supabase env vars missing: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY");
        return;
      }

      const [sectionsRes, videosRes] = await Promise.all([
        supabase.from("video_sections").select("*").order("order_index", { ascending: true }),
        supabase.from("videos").select("*").order("order_index", { ascending: true }),
      ]);

      if (sectionsRes.error) throw sectionsRes.error;
      if (videosRes.error) throw videosRes.error;

      const s = (sectionsRes.data || []) as VideoSection[];
      const v = (videosRes.data || []) as VideoItem[];

      setSections(s);
      setVideos(v);

      // First load: collapsed. Next loads: preserve expanded where ids still exist.
      setExpandedSections((prev) => {
        const sectionIds = new Set(s.map((x) => x.id));

        if (!expandedInitRef.current) {
          expandedInitRef.current = true;
          return new Set();
        }

        const next = new Set<string>();
        prev.forEach((id) => {
          if (sectionIds.has(id)) next.add(id);
        });
        return next;
      });
    } catch (error: any) {
      // eslint-disable-next-line no-console
      console.error("Error fetching archive data:", error);
      showError(error?.message || "Failed to load archive");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSaveSection(e?: React.FormEvent) {
    e?.preventDefault();

    if (!envOk) return showError("Supabase env vars missing: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY");
    if (!sectionForm.title.trim()) return showError("Title is required");

    // UI = canSee list. DB = deny list (who CANNOT see)
    const denyListToSave =
      sectionForm.visibilityMode === "public"
        ? null
        : sectionForm.whoCanView.length > 0
          ? (ALL_TEAM_TYPES.filter((t) => !sectionForm.whoCanView.includes(t)) as TeamType[])
          : "__BLOCK__";

    if (denyListToSave === "__BLOCK__") {
      return showError("Restricted sections must have at least 1 team ticked.");
    }

    // If deny list is empty, it behaves like public; store null to keep it clean
    const whoCanViewToSave = Array.isArray(denyListToSave) && denyListToSave.length === 0 ? null : (denyListToSave as any);

    setSaving(true);

    try {
      if (editingSection) {
        const { error } = await supabase
          .from("video_sections")
          .update({
            title: sectionForm.title.trim(),
            description: sectionForm.description.trim() || null,
            who_can_view: whoCanViewToSave,
          })
          .eq("id", editingSection.id);

        if (error) throw error;

        setShowSectionModal(false);
        setEditingSection(null);
        showMessage("Section updated successfully!");
      } else {
        const maxOrder = sections.length > 0 ? Math.max(...sections.map((s) => s.order_index ?? 0)) : 0;

        const { error } = await supabase.from("video_sections").insert({
          title: sectionForm.title.trim(),
          description: sectionForm.description.trim() || null,
          order_index: maxOrder + 1,
          created_by: userId,
          who_can_view: whoCanViewToSave,
        });

        if (error) throw error;

        setShowSectionModal(false);
        showMessage("Section created successfully!");
      }

      await fetchData({ silent: true });
    } catch (error: any) {
      // eslint-disable-next-line no-console
      console.error("Error saving section:", error);
      showError(error?.message || "Failed to save section");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveVideo(e?: React.FormEvent) {
    e?.preventDefault();

    if (!envOk) return showError("Supabase env vars missing: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY");
    if (!selectedSectionId) return showError("No section selected");
    if (!videoForm.title.trim()) return showError("Title is required");
    if (!videoForm.video_url.trim()) return showError("Video URL is required");

    const videoId = getYouTubeVideoId(videoForm.video_url);
    if (!videoId) return showError("Please enter a valid YouTube URL");

    setSaving(true);

    try {
      const sectionVideos = videos.filter((v) => v.section_id === selectedSectionId);
      const maxOrder = sectionVideos.length > 0 ? Math.max(...sectionVideos.map((v) => v.order_index ?? 0)) : 0;

      const { error } = await supabase.from("videos").insert({
        section_id: selectedSectionId,
        title: videoForm.title.trim(),
        description: videoForm.description.trim() || null,
        video_url: videoForm.video_url.trim(),
        order_index: maxOrder + 1,
        created_by: userId,
      });

      if (error) throw error;

      setShowVideoModal(false);
      setSelectedSectionId(null);
      showMessage("Video added successfully!");
      await fetchData({ silent: true });
    } catch (error: any) {
      // eslint-disable-next-line no-console
      console.error("Error saving video:", error);
      showError(error?.message || "Failed to save video");
    } finally {
      setSaving(false);
    }
  }

  const confirmDeleteSection = (section: VideoSection) => {
    setConfirmAction({
      kind: "delete-section",
      id: section.id,
      label: section.title,
    });
  };

  const confirmDeleteVideo = (video: VideoItem) => {
    setConfirmAction({
      kind: "delete-video",
      id: video.id,
      label: video.title,
      sectionId: video.section_id,
    });
  };

  const performConfirmedAction = async () => {
    if (!confirmAction) return;

    const action = confirmAction;
    setConfirmAction(null);

    if (!envOk) return showError("Supabase env vars missing: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY");

    setSaving(true);

    try {
      if (action.kind === "delete-video") {
        const { error } = await supabase.from("videos").delete().eq("id", action.id);
        if (error) throw error;
        showMessage("Video deleted successfully!");
      }

      if (action.kind === "delete-section") {
        const { error: vErr } = await supabase.from("videos").delete().eq("section_id", action.id);
        if (vErr) throw vErr;

        const { error: sErr } = await supabase.from("video_sections").delete().eq("id", action.id);
        if (sErr) throw sErr;

        showMessage("Section deleted successfully!");
      }

      await fetchData({ silent: true });
    } catch (error: any) {
      // eslint-disable-next-line no-console
      console.error("Delete action failed:", error);
      showError(error?.message || "Delete failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className={`${palette.subtle}`}>Loading archive...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      {/* Success/Error Messages */}
      {showSuccessMessage && (
        <div className="fixed top-4 right-4 bg-emerald-500/10 text-emerald-400 p-4 rounded-lg shadow-lg z-[9998] border border-emerald-500/30 max-w-[90vw]">
          {showSuccessMessage}
        </div>
      )}
      {showErrorMessage && (
        <div className="fixed top-4 right-4 bg-red-500/10 text-red-400 p-4 rounded-lg shadow-lg z-[9998] border border-red-500/30 max-w-[90vw]">
          <div className="flex items-center space-x-2">
            <AlertCircle size={20} />
            <span className="break-words">{showErrorMessage}</span>
          </div>
        </div>
      )}

      <section
        ref={sectionRef}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-4 py-8 sm:px-6 sm:py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? "motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]" : "opacity-0"
        }`}
      >
        {/* Page Header */}
        <header className={`rounded-3xl p-5 sm:p-6 transition ${palette.card}`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}
                >
                  <Shield className="h-4 w-4" />
                  Archive Library
                </span>
              </div>
              <div>
                <h1 className="text-3xl font-bold">Archive</h1>
                <p className={`${palette.subtle} mt-1`}>Manage video sections and training materials</p>
              </div>
            </div>

            <Button
              variant="primary"
              onClick={openAddSection}
              leftIcon={<Plus size={18} />}
              type="button"
              className="w-full sm:w-auto"
            >
              Add Section
            </Button>
          </div>
        </header>

        {/* Sections Card */}
        <div className={`rounded-3xl border p-4 sm:p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Video className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">Sections</h2>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => fetchData()} type="button" className="w-full sm:w-auto">
                Refresh
              </Button>
            </div>
          </div>

          {sections.length === 0 ? (
            <div className="text-center py-12">
              <Video className="h-16 w-16 mx-auto mb-4 opacity-70" />
              <h3 className="text-xl font-semibold mb-2">No sections yet</h3>
              <p className={`${palette.subtle} mb-6`}>Create your first video section to get started</p>
              <Button
                variant="primary"
                onClick={openAddSection}
                leftIcon={<Plus size={18} />}
                type="button"
                className="w-full sm:w-auto"
              >
                Add First Section
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {sections.map((section) => {
                const isExpanded = expandedSections.has(section.id);
                const sectionVideos = getVideosForSection(section.id);
                const publicSection = isPublicSection(section);
                const blocked = (section.who_can_view || []).filter(Boolean) as TeamType[];

                return (
                  <div
                    key={section.id}
                    className={`rounded-2xl border transition overflow-hidden ${palette.border} ${palette.card}`}
                  >
                    {/* Section header row */}
                    <div
                      className="p-4 sm:p-5 cursor-pointer hover:bg-white/5 transition-colors"
                      onClick={() => toggleSection(section.id)}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className={`p-2 rounded-lg ${palette.accent} flex-shrink-0 mt-0.5`}>
                            {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                              <h3 className="text-base sm:text-lg font-semibold break-words leading-snug">
                                {section.title}
                              </h3>

                              <span
                                className={`w-fit px-3 py-1 rounded-full text-xs border ${palette.border} ${palette.accent}`}
                              >
                                {sectionVideos.length} video{sectionVideos.length !== 1 ? "s" : ""}
                              </span>

                              <span className={`w-fit px-3 py-1 rounded-full text-xs border ${palette.border} ${palette.accent}`}>
                                {publicSection ? "Public" : "Restricted"}
                              </span>
                            </div>

                            {section.description && (
                              <p className={`text-sm mt-1 ${palette.subtle} break-words`}>{section.description}</p>
                            )}

                            {!publicSection && blocked.length > 0 && (
                              <p className={`text-xs mt-2 ${palette.subtle} break-words`}>
                                Not visible to: {blocked.join(", ")}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openAddVideo(section.id)}
                            className="hover:bg-white/5"
                            type="button"
                            title="Add Video"
                          >
                            <Plus size={16} />
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditSection(section)}
                            className="hover:bg-white/5"
                            type="button"
                            title="Edit Section"
                          >
                            <Edit2 size={16} />
                          </Button>

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => confirmDeleteSection(section)}
                            className="text-red-400 hover:text-red-300 hover:bg-red-500/10"
                            type="button"
                            title="Delete Section"
                          >
                            <Trash2 size={16} />
                          </Button>
                        </div>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className={`border-t ${palette.border} p-4 sm:p-5`}>
                        {sectionVideos.length === 0 ? (
                          <div className="text-center py-10">
                            <Video className="h-10 w-10 mx-auto mb-3 opacity-70" />
                            <p className={`${palette.subtle}`}>No videos in this section</p>
                            <Button
                              variant="secondary"
                              className="mt-4 w-full sm:w-auto"
                              onClick={() => openAddVideo(section.id)}
                              leftIcon={<Plus size={16} />}
                              type="button"
                            >
                              Add Video
                            </Button>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                            {sectionVideos.map((video) => {
                              const videoId = getYouTubeVideoId(video.video_url);

                              return (
                                <div
                                  key={video.id}
                                  className={`rounded-2xl border overflow-hidden transition hover:shadow-lg ${palette.border} ${palette.card}`}
                                >
                                  <div className="aspect-video bg-black">
                                    {videoId ? (
                                      <iframe
                                        src={`https://www.youtube.com/embed/${videoId}`}
                                        title={video.title}
                                        className="w-full h-full"
                                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                        allowFullScreen
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center">
                                        <p className="text-sm text-white/70">Invalid video URL</p>
                                      </div>
                                    )}
                                  </div>

                                  <div className="p-4">
                                    <div className="flex items-start justify-between gap-3">
                                      <div className="min-w-0 flex-1">
                                        <h4 className="font-semibold break-words leading-snug">{video.title}</h4>
                                        {video.description && (
                                          <p className={`text-sm mt-1 ${palette.subtle} break-words`}>
                                            {video.description}
                                          </p>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-2 flex-shrink-0">
                                        <a
                                          href={video.video_url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="p-2 rounded-lg hover:bg-white/5 transition-colors"
                                          title="Open in YouTube"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <ExternalLink size={16} />
                                        </a>

                                        <button
                                          onClick={() => confirmDeleteVideo(video)}
                                          className="p-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors"
                                          title="Delete Video"
                                          type="button"
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Section Modal */}
      <EnhancedModal
        isOpen={showSectionModal}
        onClose={() => {
          setShowSectionModal(false);
          setEditingSection(null);
          setSectionForm({
            title: "",
            description: "",
            visibilityMode: "public",
            whoCanView: [...ALL_TEAM_TYPES],
          });
        }}
        title={editingSection ? "Edit Section" : "Add New Section"}
        palette={palette}
      >
        <form onSubmit={handleSaveSection} className="space-y-4">
          <FormInput
            label="Title"
            value={sectionForm.title}
            onChange={(v) => setSectionForm((p) => ({ ...p, title: v }))}
            placeholder="e.g., Connecteam Training"
            required
            palette={palette}
          />

          <FormTextarea
            label="Description"
            value={sectionForm.description}
            onChange={(v) => setSectionForm((p) => ({ ...p, description: v }))}
            placeholder="Optional description for this section"
            palette={palette}
            rows={4}
          />

          <WhoCanViewPicker
            mode={sectionForm.visibilityMode}
            value={sectionForm.whoCanView}
            onModeChange={(m) =>
              setSectionForm((p) => ({
                ...p,
                visibilityMode: m,
              }))
            }
            onChange={(next) => setSectionForm((p) => ({ ...p, whoCanView: next }))}
            palette={palette}
          />

          <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setShowSectionModal(false);
                setEditingSection(null);
                setSectionForm({
                  title: "",
                  description: "",
                  visibilityMode: "public",
                  whoCanView: [...ALL_TEAM_TYPES],
                });
              }}
              className="hover:bg-white/5 w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving} className="w-full sm:w-auto">
              {saving ? "Saving..." : editingSection ? "Save Changes" : "Create Section"}
            </Button>
          </div>
        </form>
      </EnhancedModal>

      {/* Video Modal */}
      <EnhancedModal
        isOpen={showVideoModal}
        onClose={() => {
          setShowVideoModal(false);
          setSelectedSectionId(null);
          setVideoForm({ title: "", description: "", video_url: "" });
        }}
        title="Add Video"
        palette={palette}
      >
        <form onSubmit={handleSaveVideo} className="space-y-4">
          <FormInput
            label="Title"
            value={videoForm.title}
            onChange={(v) => setVideoForm((p) => ({ ...p, title: v }))}
            placeholder="e.g., How to Clock In"
            required
            palette={palette}
          />
          <FormTextarea
            label="Description"
            value={videoForm.description}
            onChange={(v) => setVideoForm((p) => ({ ...p, description: v }))}
            placeholder="Optional description for this video"
            palette={palette}
            rows={4}
          />
          <FormInput
            label="YouTube URL"
            value={videoForm.video_url}
            onChange={(v) => setVideoForm((p) => ({ ...p, video_url: v }))}
            placeholder="https://www.youtube.com/watch?v=..."
            required
            palette={palette}
          />
          <p className={`text-xs ${palette.subtle}`}>Supports youtube.com/watch, youtu.be, and shorts URLs</p>

          <div className="flex flex-col sm:flex-row justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setShowVideoModal(false);
                setSelectedSectionId(null);
                setVideoForm({ title: "", description: "", video_url: "" });
              }}
              className="hover:bg-white/5 w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving} className="w-full sm:w-auto">
              {saving ? "Saving..." : "Add Video"}
            </Button>
          </div>
        </form>
      </EnhancedModal>

      {/* Confirm Delete */}
      <ConfirmModal
        isOpen={!!confirmAction}
        title="Are you sure?"
        message={
          confirmAction
            ? confirmAction.kind === "delete-section"
              ? `Are you sure you want to delete this section: "${confirmAction.label}"? This will also delete all videos in this section.`
              : `Are you sure you want to delete this video: "${confirmAction.label}"?`
            : "Are you sure you want to do this?"
        }
        confirmText={saving ? "Deleting..." : "Yes"}
        cancelText="No"
        onConfirm={saving ? () => {} : performConfirmedAction}
        onCancel={() => (saving ? {} : setConfirmAction(null))}
        palette={palette}
      />
    </div>
  );
}

export default ArchiveManager;
