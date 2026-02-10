// src/pages/operative/ArchiveOperative.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Video, ChevronDown, ChevronUp, ExternalLink, Shield, AlertCircle } from "lucide-react";
import { supabase } from "../../lib/supabase"; // USE SHARED CLIENT
import { Button } from "../../components/ui/Button";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";

const STYLE_ID = "operative-archive-animations";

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
  who_can_view?: string[] | null;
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

function normalizeTeamType(value: unknown): string {
  let norm = String(value ?? "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .replace(/\s*\/\s*/g, " / ")
    .trim();

  const alias: Record<string, string> = {
    SUBCONTRATOR: "SUBCONTRACTOR",
    "SUB CONTRACTOR": "SUBCONTRACTOR",
    "RS MULTI TRADER": "RS MULTITRADER",
    "CLEANING/DECS": "CLEANING / DECS",
    "CLEANING/ DECS": "CLEANING / DECS",
    "CLEANING /DECS": "CLEANING / DECS",
  };

  if (alias[norm]) norm = alias[norm];
  return norm;
}

function coerceToKnownTeamType(value: unknown): TeamType | null {
  const norm = normalizeTeamType(value);
  if (!norm) return null;

  const match = TEAM_TYPE_OPTIONS.find((opt) => normalizeTeamType(opt.value) === norm);
  return match ? match.value : null;
}

function canViewSection(section: VideoSection, teamType: TeamType | null): boolean {
  const raw = Array.isArray(section.who_can_view) ? section.who_can_view : [];
  const denyList = raw.map(normalizeTeamType).filter(Boolean);

  // Public section (no deny list) => visible to everyone
  if (denyList.length === 0) return true;

  // Restricted section but we don't know user's team => hide for safety
  if (!teamType) return false;

  // Check if user's team type is in the deny list
  const userTeamNormalized = normalizeTeamType(teamType);
  const isInDenyList = denyList.includes(userTeamNormalized);

  // If user IS in deny list => cannot view; if NOT in deny list => can view
  return !isInDenyList;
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
   ArchiveOperative Page (view-only)
----------------------------- */
export function ArchiveOperative() {
  const [theme] = useThemeSync();
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [teamType, setTeamType] = useState<TeamType | null>(null);

  const [sections, setSections] = useState<VideoSection[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);

  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const expandedInitRef = useRef(false);

  const [showErrorMessage, setShowErrorMessage] = useState<string | null>(null);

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

  const showError = (message: string) => {
    setShowErrorMessage(message);
    setTimeout(() => setShowErrorMessage(null), 3500);
  };

  function toggleSection(sectionId: string) {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  }

  function getVideosForSection(sectionId: string) {
    return videos.filter((v) => v.section_id === sectionId);
  }

  async function fetchTeamType(): Promise<TeamType | null> {
    try {
      console.log("[Archive] Starting team type fetch...");

      const { data: authData, error: authError } = await supabase.auth.getUser();

      if (authError) {
        console.error("[Archive] Auth error:", authError.message);
        return null;
      }

      const user = authData?.user;
      const uid = user?.id;

      if (!uid) {
        console.error("[Archive] No user ID found");
        return null;
      }

      console.log("[Archive] User ID:", uid);

      // 1) Check auth metadata
      const metaFields = ["team_type", "teamType"];
      for (const field of metaFields) {
        const userMetaValue = user?.user_metadata?.[field];
        const appMetaValue = user?.app_metadata?.[field];

        if (userMetaValue) {
          const tt = coerceToKnownTeamType(userMetaValue);
          if (tt) {
            console.log(`[Archive] Found in user_metadata.${field}:`, tt);
            return tt;
          }
        }
        if (appMetaValue) {
          const tt = coerceToKnownTeamType(appMetaValue);
          if (tt) {
            console.log(`[Archive] Found in app_metadata.${field}:`, tt);
            return tt;
          }
        }
      }

      console.log("[Archive] No team_type in auth metadata, querying users table...");

      // 2) Query users table
      const { data: userData, error: userError } = await supabase.from("users").select("team_id").eq("id", uid).maybeSingle();

      if (userError) {
        console.error("[Archive] Users query error:", userError.message);
        return null;
      }

      if (!userData) {
        console.log("[Archive] No user data returned from users table");
        return null;
      }

      console.log("[Archive] User's team_id:", userData.team_id);

      const teamId = userData.team_id;

      if (!teamId) {
        console.log("[Archive] No team_id found for user");
        return null;
      }

      // 3) Query teams table
      console.log("[Archive] Querying teams table for team_id:", teamId);

      const { data: teamData, error: teamError } = await supabase
        .from("teams")
        .select("team_name, team_type")
        .eq("id", teamId)
        .maybeSingle();

      if (teamError) {
        console.error("[Archive] Teams query error:", teamError.message);
        return null;
      }

      if (!teamData) {
        console.log("[Archive] No team data returned");
        return null;
      }

      console.log("[Archive] Team found:", teamData.team_name, "type:", teamData.team_type);

      const tt = coerceToKnownTeamType(teamData.team_type);
      if (tt) {
        console.log("[Archive] Successfully resolved team type:", tt);
        return tt;
      } else {
        console.log(`[Archive] team_type "${teamData.team_type}" doesn't match known types`);
        return null;
      }
    } catch (err: any) {
      console.error("[Archive] fetchTeamType exception:", err);
      return null;
    }
  }

  async function fetchData(opts?: { silent?: boolean }) {
    const silent = Boolean(opts?.silent);
    if (!silent) setLoading(true);

    try {
      // Get user's team type
      const tt = await fetchTeamType();
      setTeamType(tt);

      console.log("[Archive] ====== FINAL TEAM TYPE:", tt, "======");

      // Fetch sections and videos
      const [sectionsRes, videosRes] = await Promise.all([
        supabase.from("video_sections").select("*").order("order_index", { ascending: true }),
        supabase.from("videos").select("*").order("order_index", { ascending: true }),
      ]);

      if (sectionsRes.error) throw sectionsRes.error;
      if (videosRes.error) throw videosRes.error;

      const allSections = (sectionsRes.data || []) as VideoSection[];

      console.log("[Archive] All sections:", allSections.map((s) => ({ title: s.title, who_can_view: s.who_can_view })));

      // Filter sections based on deny-list logic
      const allowedSections = allSections.filter((s) => {
        const canView = canViewSection(s, tt);
        console.log(
          `[Archive] Section "${s.title}" | deny_list: ${JSON.stringify(s.who_can_view)} | user_team: ${tt} | canView: ${canView}`
        );
        return canView;
      });

      console.log("[Archive] Allowed sections:", allowedSections.map((s) => s.title));

      const allowedSectionIds = new Set(allowedSections.map((s) => s.id));
      const allowedVideos = ((videosRes.data || []) as VideoItem[]).filter((v) => allowedSectionIds.has(v.section_id));

      setSections(allowedSections);
      setVideos(allowedVideos);

      setExpandedSections((prev) => {
        const sectionIds = new Set(allowedSections.map((x) => x.id));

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
      console.error("[Archive] Error:", error);
      showError(error?.message || "Failed to load archive");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
      {showErrorMessage && (
        <div className="fixed top-4 right-4 bg-red-500/10 text-red-400 p-4 rounded-lg shadow-lg z-[9998] border border-red-500/30 max-w-[90vw]">
          <div className="flex items-center space-x-2">
            <AlertCircle size={20} />
            <span className="break-words">{showErrorMessage}</span>
          </div>
        </div>
      )}

      <section
        ref={sectionRef as any}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-4 py-8 sm:px-6 sm:py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? "motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]" : "opacity-0"
        }`}
      >
        {/* Header */}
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
                <p className={`${palette.subtle} mt-1`}>Training videos and materials</p>
              </div>
            </div>

            <Button variant="secondary" onClick={() => fetchData()} type="button" className="w-full sm:w-auto">
              Refresh
            </Button>
          </div>
        </header>

        {/* Sections */}
        <div className={`rounded-3xl border p-4 sm:p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Video className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">Sections</h2>
            </div>
          </div>

          {sections.length === 0 ? (
            <div className="text-center py-12">
              <Video className="h-16 w-16 mx-auto mb-4 opacity-70" />
              <h3 className="text-xl font-semibold mb-2">No sections available</h3>
              <p className={`${palette.subtle}`}>If you think you should have access, ask your manager to check the section visibility.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {sections.map((section) => {
                const isExpanded = expandedSections.has(section.id);
                const sectionVideos = getVideosForSection(section.id);

                return (
                  <div key={section.id} className={`rounded-2xl border transition overflow-hidden ${palette.border} ${palette.card}`}>
                    <div className="p-4 sm:p-5 cursor-pointer hover:bg-white/5 transition-colors" onClick={() => toggleSection(section.id)}>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className={`p-2 rounded-lg ${palette.accent} flex-shrink-0 mt-0.5`}>
                            {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                              <h3 className="text-base sm:text-lg font-semibold break-words leading-snug">{section.title}</h3>
                              <span className={`w-fit px-3 py-1 rounded-full text-xs border ${palette.border} ${palette.accent}`}>
                                {sectionVideos.length} video{sectionVideos.length !== 1 ? "s" : ""}
                              </span>
                            </div>

                            {section.description && <p className={`text-sm mt-1 ${palette.subtle} break-words`}>{section.description}</p>}
                          </div>
                        </div>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className={`border-t ${palette.border} p-4 sm:p-5`}>
                        {sectionVideos.length === 0 ? (
                          <div className="text-center py-10">
                            <Video className="h-10 w-10 mx-auto mb-3 opacity-70" />
                            <p className={`${palette.subtle}`}>No videos in this section</p>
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
                                        {video.description && <p className={`text-sm mt-1 ${palette.subtle} break-words`}>{video.description}</p>}
                                      </div>

                                      <div className="flex items-center gap-2 flex-shrink-0">
                                        {/* FIX: missing <a ...> opening tag caused the JSX errors */}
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
    </div>
  );
}

export default ArchiveOperative;
