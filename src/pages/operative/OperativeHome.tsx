// src/pages/operative/OperativeHome.tsx
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Car, FileText, History, User, Video, Shield, Calendar } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { supabase } from '../../lib/supabase';
import { toast } from 'react-hot-toast';
import { LoadingSpinner } from '../../components/ui/LoadingSpinner';

const STYLE_ID = "operative-home-animations";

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
// Tool Card Component
// -----------------------------
interface ToolCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  buttonText: string;
  onClick: () => void;
  palette: {
    text: string;
    subtle: string;
    border: string;
    card: string;
    accent: string;
    glow: string;
  };
}

function ToolCard({ icon, title, description, buttonText, onClick, palette }: ToolCardProps) {
  return (
    <div className={`rounded-3xl border p-6 transition ${palette.border} ${palette.card}`}>
      <div className="flex items-center space-x-3 mb-4">
        <div className={`p-2 rounded-lg ${palette.accent}`}>
          {icon}
        </div>
        <h2 className="text-xl font-semibold">{title}</h2>
      </div>
      <p className={`mb-6 text-sm leading-relaxed ${palette.subtle}`}>
        {description}
      </p>
      <Button
        variant="primary"
        className="w-full"
        onClick={onClick}
      >
        {buttonText}
      </Button>
    </div>
  );
}

// -----------------------------
// OperativeHome
// -----------------------------
export function OperativeHome() {
  const navigate = useNavigate();
  const [theme] = useThemeSync();
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
      @keyframes operative-intro {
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

  // Fetch user name
  useEffect(() => {
    const fetchUserName = async () => {
      try {
        // Get the current authenticated user
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData?.user) {
          console.error('Failed to get authenticated user:', authError);
          return;
        }
        const userId = authData.user.id;

        // Query the users table for the name field
        const { data, error } = await supabase
          .from('users')
          .select('name')
          .eq('id', userId)
          .single();

        if (error) {
          console.error('Failed to fetch user name:', error.message);
          toast.error('Failed to load your name');
          return;
        }
        setUserName(data.name);
      } catch (err) {
        console.error('Error fetching user name:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchUserName();
  }, []);

  // Tool cards data
  const toolCards = [
    {
      icon: <Briefcase className="h-6 w-6" />,
      title: 'My Jobs',
      description: 'View and manage your assigned jobs, track progress, and submit updates.',
      buttonText: 'View Jobs',
      onClick: () => navigate('/operative/jobs'),
    },
    {
      icon: <Car className="h-6 w-6" />,
      title: 'Parking',
      description: 'Find and view available parking spots near your job locations. 🚗',
      buttonText: 'View Parking',
      onClick: () => navigate('/operative/parking'),
    },
    {
      icon: <Video className="h-6 w-6" />,
      title: 'Video Archive',
      description: 'Access training videos and materials to help you with your work.',
      buttonText: 'View Archive',
      onClick: () => navigate('/operative/archive'),
    },
    {
      icon: <History className="h-6 w-6" />,
      title: 'Past Jobs',
      description: 'View your completed jobs and review work history.',
      buttonText: 'View Past Jobs',
      onClick: () => navigate('/operative/past-jobs'),
    },
    {
      icon: <FileText className="h-6 w-6" />,
      title: 'Policies & Procedures',
      description: 'Access company policies, procedures, and guidelines.',
      buttonText: 'View Policies',
      onClick: () => navigate('/documents'),
    },
    {
      icon: <User className="h-6 w-6" />,
      title: 'Account Settings',
      description: 'Manage your account settings, change password, and update preferences.',
      buttonText: 'Manage Account',
      onClick: () => navigate('/operative/account'),
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center space-y-4">
          <LoadingSpinner size="lg" />
          <p className={`${palette.subtle}`}>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <section
        ref={sectionRef}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? "motion-safe:animate-[operative-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]" : "opacity-0"
        }`}
      >
        {/* Header */}
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}>
                  <Shield className="h-4 w-4" />
                  Operative Portal
                </span>
              </div>
              <div>
                <h1 className="text-2xl font-bold">
                  Welcome back{userName ? `, ${userName}` : ''}
                </h1>
                <p className={`mt-2 text-sm ${palette.subtle}`}>
                  Quick access to your tools.
                </p>
              </div>
            </div>
            <div className="hidden md:flex items-center gap-2 text-xs">
              <Calendar className={`h-4 w-4 ${palette.subtle}`} />
              <span className={palette.subtle}>
                {new Date().toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'short',
                  day: '2-digit',
                })}
              </span>
            </div>
          </div>
        </header>

        {/* Tool Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {toolCards.map((card, index) => (
            <ToolCard
              key={index}
              icon={card.icon}
              title={card.title}
              description={card.description}
              buttonText={card.buttonText}
              onClick={card.onClick}
              palette={palette}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

export default OperativeHome;