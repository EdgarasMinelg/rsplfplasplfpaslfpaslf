// ────────────────────────────────────────────────────────────────
// src/pages/manager/ParkingManager.tsx
// ────────────────────────────────────────────────────────────────
import 'leaflet/dist/leaflet.css';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMapEvents,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { supabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { toast } from 'react-hot-toast';
import {
  Car,
  MapPin,
  Plus,
  Search,
  Navigation,
  Shield,
  Building2,
  X,
  Eye,
  Trash2,
  Edit,
  PoundSterling,
  Clock,
  Calendar,
  Info,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
} from 'lucide-react';
import type { Database } from '../../lib/database.types';

/* -----------------------------
   Types
----------------------------- */
type Spot = Database['public']['Tables']['parking_spots']['Row'];

interface PaidParking {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  type: string;
  notes: string | null;
  cost: number;
  duration_value: number;
  duration_unit: 'minutes' | 'hours';
  parking_date: string;
  vehicle: string | null;
  added_by: string | null;
  created_at: string | null;
}

interface LatLng {
  lat: number;
  lng: number;
}

type SortField = 'parking_date' | 'address' | 'cost' | 'duration' | 'vehicle';
type SortDirection = 'asc' | 'desc';

/* -----------------------------
   Theme & Utilities (match UsersList)
----------------------------- */
const STYLE_ID = 'manager-parking-animations';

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
   Palette-aware UI (match UsersList)
----------------------------- */
function StatsCard({
  title,
  value,
  icon,
  onClick,
  className = '',
  palette,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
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
        </div>
        <div className="p-3 rounded-xl bg-white/5">{icon}</div>
      </div>
    </div>
  );
}

function FormInput({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  required = false,
  palette,
  step,
  min,
  className = '',
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  palette: any;
  step?: string;
  min?: string;
  className?: string;
}) {
  // Add dark color scheme for date inputs to make calendar icon white
  const dateInputStyle = type === 'date' ? { colorScheme: 'dark' } : {};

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
        step={step}
        min={min}
        style={dateInputStyle}
        className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60 ${className}`}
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

function LocationSearchBox({
  onLocationFound,
  palette,
}: {
  onLocationFound: (lat: number, lng: number) => void;
  palette: any;
}) {
  const [searchText, setSearchText] = useState('');
  const [searching, setSearching] = useState(false);

  async function handleSearch() {
    if (!searchText.trim()) return toast.error('Please enter an address or postcode');
    setSearching(true);
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          searchText.trim()
        )}&limit=1`
      );
      const [hit] = (await r.json()) as Array<{ lat: string; lon: string }>;
      if (!hit) return toast.error('Location not found');
      onLocationFound(+hit.lat, +hit.lon);
      toast.success('Location found! Click on the map to set exact position.');
    } catch {
      toast.error('Geocoding failed');
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="flex space-x-2">
      <div className="relative flex-1">
        <Search className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`} size={16} />
        <input
          type="text"
          placeholder="Search postcode to zoom map..."
          className={`pl-9 pr-3 py-2 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent w-full text-sm text-current placeholder-white/60 dark:placeholder-white/60`}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
        />
      </div>
      <Button
        variant="secondary"
        size="sm"
        onClick={handleSearch}
        disabled={searching}
        className="px-3"
      >
        {searching ? '...' : 'Zoom'}
      </Button>
    </div>
  );
}

function ParkingSpotCard({
  spot,
  distance,
  onView,
  onDelete,
  onDirections,
  palette,
}: {
  spot: Spot;
  distance?: number;
  onView: () => void;
  onDelete: () => void;
  onDirections: () => void;
  palette: any;
}) {
  const distanceKm = distance ? (distance / 1000).toFixed(2) : null;

  const typeBadge = (type: string) => {
    switch (type) {
      case 'public':
        return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      case 'permit':
        return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
      case 'private':
        return 'bg-red-500/15 text-red-400 border-red-500/30';
      default:
        return 'bg-white/10 text-white border-white/20';
    }
  };

  return (
    <div className={`rounded-2xl p-6 border transition hover:shadow-lg group ${palette.border} ${palette.card}`}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className="p-3 rounded-xl bg-white/5 flex-shrink-0">
            <Car className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold truncate">{spot.name}</h3>
            {spot.address && (
              <div className={`flex items-center space-x-2 text-sm ${palette.subtle} mt-1`}>
                <MapPin className="h-4 w-4 flex-shrink-0" />
                <span className="break-words">{spot.address}</span>
              </div>
            )}
            {distanceKm && <p className={`text-xs mt-1 ${palette.subtle}`}>{distanceKm} km away</p>}
          </div>
        </div>
      </div>

      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Type</span>
          <span className={`px-3 py-1 rounded-full text-xs font-medium border ${typeBadge(spot.type)}`}>
            {spot.type.charAt(0).toUpperCase() + spot.type.slice(1)}
          </span>
        </div>

        {spot.notes && (
          <div className="space-y-1">
            <span className={`text-sm ${palette.subtle}`}>Notes</span>
            <p className="text-sm bg-white/5 rounded-lg p-2">{spot.notes}</p>
          </div>
        )}
      </div>

      <div className={`flex space-x-2 pt-4 border-t ${palette.border}`}>
        <Button
          variant="ghost"
          size="sm"
          onClick={onView}
          className="flex-1 hover:bg-white/5"
          leftIcon={<Eye size={16} />}
        >
          View
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onDirections}
          className="flex-1 hover:bg-white/5"
          leftIcon={<Navigation size={16} />}
        >
          Directions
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

function PaidParkingCard({
  spot,
  distance,
  onView,
  onEdit,
  onDelete,
  onDirections,
  palette,
}: {
  spot: PaidParking;
  distance?: number;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDirections: () => void;
  palette: any;
}) {
  const distanceKm = distance ? (distance / 1000).toFixed(2) : null;

  const formatDuration = (value: number, unit: string) => {
    if (unit === 'hours') {
      return value === 1 ? '1 hour' : `${value} hours`;
    }
    return value === 1 ? '1 minute' : `${value} minutes`;
  };

  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className={`rounded-2xl p-6 border transition hover:shadow-lg group ${palette.border} ${palette.card}`}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-4 min-w-0 flex-1">
          <div className="p-3 rounded-xl bg-emerald-500/15 flex-shrink-0">
            <PoundSterling className="h-6 w-6 text-emerald-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold truncate">{spot.name}</h3>
            {spot.address && (
              <div className={`flex items-center space-x-2 text-sm ${palette.subtle} mt-1`}>
                <MapPin className="h-4 w-4 flex-shrink-0" />
                <span className="break-words">{spot.address}</span>
              </div>
            )}
            {distanceKm && <p className={`text-xs mt-1 ${palette.subtle}`}>{distanceKm} km away</p>}
          </div>
        </div>
      </div>

      <div className="space-y-3 mb-4">
        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Type</span>
          <span className="px-3 py-1 rounded-full text-xs font-medium border bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
            PAID
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Date</span>
          <span className="flex items-center space-x-1">
            <Calendar className="h-4 w-4" />
            <span>{formatDate(spot.parking_date)}</span>
          </span>
        </div>

        {spot.vehicle && (
          <div className="flex items-center justify-between">
            <span className={`text-sm ${palette.subtle}`}>Vehicle</span>
            <span className="flex items-center space-x-1">
              <Car className="h-4 w-4" />
              <span className="font-medium">{spot.vehicle}</span>
            </span>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Cost</span>
          <span className="text-lg font-semibold text-emerald-400">£{Number(spot.cost).toFixed(2)}</span>
        </div>

        <div className="flex items-center justify-between">
          <span className={`text-sm ${palette.subtle}`}>Duration</span>
          <span className="flex items-center space-x-1">
            <Clock className="h-4 w-4" />
            <span>{formatDuration(spot.duration_value, spot.duration_unit)}</span>
          </span>
        </div>

        {spot.notes && (
          <div className="space-y-1">
            <span className={`text-sm ${palette.subtle}`}>Notes</span>
            <p className="text-sm bg-white/5 rounded-lg p-2">{spot.notes}</p>
          </div>
        )}
      </div>

      <div className={`space-y-2 pt-4 border-t ${palette.border}`}>
        <div className="flex space-x-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onView}
            className="flex-1 hover:bg-white/5"
            leftIcon={<Eye size={16} />}
          >
            View
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onDirections}
            className="flex-1 hover:bg-white/5"
            leftIcon={<Navigation size={16} />}
          >
            Directions
          </Button>
        </div>
        <div className="flex space-x-2">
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
    </div>
  );
}

/* -----------------------------
   Paid Parking Detail Modal
----------------------------- */
function PaidParkingDetailModal({
  spot,
  onClose,
  onView,
  onEdit,
  onDelete,
  onDirections,
  palette,
}: {
  spot: PaidParking;
  onClose: () => void;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDirections: () => void;
  palette: any;
}) {
  const formatDuration = (value: number, unit: string) => {
    if (unit === 'hours') {
      return value === 1 ? '1 hour' : `${value} hours`;
    }
    return value === 1 ? '1 minute' : `${value} minutes`;
  };

  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-md rounded-3xl bg-black border border-white/12 p-6 shadow-2xl">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg hover:bg-white/10 transition"
        >
          <X className="h-5 w-5 text-white/60" />
        </button>

        {/* Header */}
        <div className="flex items-center space-x-4 mb-6">
          <div className="p-3 rounded-xl bg-emerald-500/15 flex-shrink-0">
            <PoundSterling className="h-6 w-6 text-emerald-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-semibold text-white truncate">{spot.name}</h3>
            {spot.address && (
              <div className="flex items-center space-x-2 text-sm text-white/60 mt-1">
                <MapPin className="h-4 w-4 flex-shrink-0" />
                <span className="break-words">{spot.address}</span>
              </div>
            )}
          </div>
        </div>

        {/* Details */}
        <div className="space-y-3 mb-6">
          <div className="flex items-center justify-between text-white">
            <span className="text-sm text-white/60">Type</span>
            <span className="px-3 py-1 rounded-full text-xs font-medium border bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
              PAID
            </span>
          </div>

          <div className="flex items-center justify-between text-white">
            <span className="text-sm text-white/60">Date</span>
            <span className="flex items-center space-x-1">
              <Calendar className="h-4 w-4" />
              <span>{formatDate(spot.parking_date)}</span>
            </span>
          </div>

          {spot.vehicle && (
            <div className="flex items-center justify-between text-white">
              <span className="text-sm text-white/60">Vehicle</span>
              <span className="flex items-center space-x-1">
                <Car className="h-4 w-4" />
                <span className="font-medium">{spot.vehicle}</span>
              </span>
            </div>
          )}

          <div className="flex items-center justify-between text-white">
            <span className="text-sm text-white/60">Cost</span>
            <span className="text-lg font-semibold text-emerald-400">£{Number(spot.cost).toFixed(2)}</span>
          </div>

          <div className="flex items-center justify-between text-white">
            <span className="text-sm text-white/60">Duration</span>
            <span className="flex items-center space-x-1">
              <Clock className="h-4 w-4" />
              <span>{formatDuration(spot.duration_value, spot.duration_unit)}</span>
            </span>
          </div>

          {spot.notes && (
            <div className="space-y-1">
              <span className="text-sm text-white/60">Notes</span>
              <p className="text-sm bg-white/5 rounded-lg p-2 text-white">{spot.notes}</p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-2 pt-4 border-t border-white/12">
          <div className="flex space-x-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onView();
                onClose();
              }}
              className="flex-1 hover:bg-white/5 text-white"
              leftIcon={<Eye size={16} />}
            >
              View on Map
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onDirections();
              }}
              className="flex-1 hover:bg-white/5 text-white"
              leftIcon={<Navigation size={16} />}
            >
              Directions
            </Button>
          </div>
          <div className="flex space-x-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onEdit();
                onClose();
              }}
              className="flex-1 hover:bg-white/5 text-white"
              leftIcon={<Edit size={16} />}
            >
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onDelete();
                onClose();
              }}
              className="flex-1 text-red-400 hover:text-red-300 hover:bg-red-500/10"
              leftIcon={<Trash2 size={16} />}
            >
              Delete
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -----------------------------
   Leaflet helpers
----------------------------- */
const LocationSelector = ({ onClick }: { onClick: (ll: LatLng) => void }) => {
  useMapEvents({
    click(e) {
      onClick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
};

const RecenterMap = ({ position }: { position: LatLng | null }) => {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView([position.lat, position.lng], 14, { animate: true });
      map.invalidateSize();
    }
  }, [position, map]);
  return null;
};

/* Component to zoom map from form search */
const ZoomToLocation = ({ position, zoom = 16 }: { position: LatLng | null; zoom?: number }) => {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView([position.lat, position.lng], zoom, { animate: true });
    }
  }, [position, map, zoom]);
  return null;
};

/* Green marker icon for paid parking */
const greenIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const blueIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

/* -----------------------------
   Utility: Haversine distance (m)
----------------------------- */
function getDistanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const hav =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(hav), Math.sqrt(1 - hav));
}

/* Get today's date in YYYY-MM-DD format */
function getTodayDate(): string {
  const today = new Date();
  return today.toISOString().split('T')[0];
}

/* Format date as dd/mm/yyyy */
function formatDateDDMMYYYY(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return dateStr;
  }
}

/* Format duration for display */
function formatDurationShort(value: number, unit: string): string {
  if (unit === 'hours') {
    return value === 1 ? '1 hr' : `${value} hrs`;
  }
  return value === 1 ? '1 min' : `${value} mins`;
}

/* -----------------------------
   Page Component
----------------------------- */
export function ParkingManager() {
  const [theme] = useThemeSync();
  const [visible, setVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  const [spots, setSpots] = useState<Spot[]>([]);
  const [paidSpots, setPaidSpots] = useState<PaidParking[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [showAddPaid, setShowAddPaid] = useState(false);
  const [editingPaidSpot, setEditingPaidSpot] = useState<PaidParking | null>(null);
  
  // Paid Parking History list state
  const [historySearchText, setHistorySearchText] = useState('');
  const [historySortField, setHistorySortField] = useState<SortField>('parking_date');
  const [historySortDirection, setHistorySortDirection] = useState<SortDirection>('desc');
  const [historyCurrentPage, setHistoryCurrentPage] = useState(1);
  const [selectedPaidSpot, setSelectedPaidSpot] = useState<PaidParking | null>(null);
  const ITEMS_PER_PAGE = 10;
  
  const [newSpot, setNewSpot] = useState<Omit<Spot, 'id' | 'created_at'>>({
    name: '',
    address: '',
    latitude: 0,
    longitude: 0,
    type: 'public',
    notes: '',
    added_by: null,
  });

  const [newPaidSpot, setNewPaidSpot] = useState({
    name: '',
    address: '',
    latitude: 0,
    longitude: 0,
    type: 'paid',
    notes: '',
    cost: '', // Store as string for proper input handling
    duration_value: 60,
    duration_unit: 'minutes' as 'minutes' | 'hours',
    parking_date: getTodayDate(),
    vehicle: '',
    added_by: null as string | null,
  });

  // Separate state for editing cost to handle decimal input properly
  const [editingCost, setEditingCost] = useState('');

  const [searchText, setSearchText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchLocation, setSearchLocation] = useState<LatLng | null>(null);
  const [nearestSpots, setNearestSpots] = useState<Spot[]>([]);
  const [nearestPaidSpots, setNearestPaidSpots] = useState<PaidParking[]>([]);

  // Form location zoom state
  const [formZoomLocation, setFormZoomLocation] = useState<LatLng | null>(null);

  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const markerRefs = useRef<{ [key: string]: L.Marker }>({});
  const paidMarkerRefs = useRef<{ [key: string]: L.Marker }>({});

  // Palette (match UsersList/ManagerHome)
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

  /* Filtered and sorted paid parking history */
  const filteredAndSortedPaidSpots = useMemo(() => {
    let filtered = [...paidSpots];

    // Apply search filter
    if (historySearchText.trim()) {
      const searchLower = historySearchText.toLowerCase().trim();
      filtered = filtered.filter((spot) => {
        const addressMatch = spot.address?.toLowerCase().includes(searchLower) || false;
        const nameMatch = spot.name.toLowerCase().includes(searchLower);
        const vehicleMatch = spot.vehicle?.toLowerCase().includes(searchLower) || false;
        const notesMatch = spot.notes?.toLowerCase().includes(searchLower) || false;
        return addressMatch || nameMatch || vehicleMatch || notesMatch;
      });
    }

    // Apply sorting
    filtered.sort((a, b) => {
      let comparison = 0;

      switch (historySortField) {
        case 'parking_date':
          comparison = new Date(a.parking_date).getTime() - new Date(b.parking_date).getTime();
          break;
        case 'address':
          comparison = (a.address || '').localeCompare(b.address || '');
          break;
        case 'cost':
          comparison = Number(a.cost) - Number(b.cost);
          break;
        case 'duration':
          // Convert both to minutes for comparison
          const aDuration = a.duration_unit === 'hours' ? a.duration_value * 60 : a.duration_value;
          const bDuration = b.duration_unit === 'hours' ? b.duration_value * 60 : b.duration_value;
          comparison = aDuration - bDuration;
          break;
        case 'vehicle':
          comparison = (a.vehicle || '').localeCompare(b.vehicle || '');
          break;
        default:
          comparison = 0;
      }

      return historySortDirection === 'desc' ? -comparison : comparison;
    });

    return filtered;
  }, [paidSpots, historySearchText, historySortField, historySortDirection]);

  /* Paginated paid spots */
  const paginatedPaidSpots = useMemo(() => {
    const startIndex = (historyCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredAndSortedPaidSpots.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredAndSortedPaidSpots, historyCurrentPage]);

  const totalPages = Math.ceil(filteredAndSortedPaidSpots.length / ITEMS_PER_PAGE);

  // Reset to page 1 when search or sort changes
  useEffect(() => {
    setHistoryCurrentPage(1);
  }, [historySearchText, historySortField, historySortDirection]);

  /* Mount animations CSS once (match UsersList) */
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

  /* Reveal on view (match UsersList) */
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

  /* Fetch spots on mount */
  useEffect(() => {
    // Fetch regular parking spots
    supabase
      .from('parking_spots')
      .select('*')
      .then(({ data, error }) => {
        if (error) toast.error('Failed to load parking spots');
        else setSpots(data || []);
      })
      .catch(() => toast.error('Failed to load parking spots'));

    // Fetch paid parking spots
    supabase
      .from('parking_purchased')
      .select('*')
      .then(({ data, error }) => {
        if (error) toast.error('Failed to load paid parking history');
        else setPaidSpots((data as PaidParking[]) || []);
      })
      .catch(() => toast.error('Failed to load paid parking history'));
  }, []);

  /* Re-compute nearest 5 for both types */
  useEffect(() => {
    if (!searchLocation) {
      setNearestSpots([]);
      setNearestPaidSpots([]);
      return;
    }

    // Nearest regular spots
    const sortedSpots = spots
      .map((s) => ({
        spot: s,
        distance: getDistanceMeters(searchLocation, { lat: s.latitude, lng: s.longitude }),
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
      .map(({ spot }) => spot);
    setNearestSpots(sortedSpots);

    // Nearest paid spots
    const sortedPaidSpots = paidSpots
      .map((s) => ({
        spot: s,
        distance: getDistanceMeters(searchLocation, { lat: s.latitude, lng: s.longitude }),
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5)
      .map(({ spot }) => spot);
    setNearestPaidSpots(sortedPaidSpots);
  }, [searchLocation, spots, paidSpots]);

  /* Fix map blank & keep tiles fresh on resize/orientation/visibility */
  useEffect(() => {
    const invalidate = () => {
      if (mapRef.current && mapContainerRef.current) {
        const container = mapContainerRef.current;
        if (container.offsetWidth > 0 && container.offsetHeight > 0) {
          mapRef.current.invalidateSize();
          mapRef.current.eachLayer((layer: L.Layer) => {
            if (layer instanceof L.TileLayer) layer.redraw();
          });
        }
      }
    };
    const raf = requestAnimationFrame(() => invalidate());
    window.addEventListener('resize', invalidate);
    window.addEventListener('orientationchange', invalidate);
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') invalidate();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('orientationchange', invalidate);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  /* Re-invalidate when form toggles */
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      if (mapRef.current) mapRef.current.invalidateSize();
    });
    return () => cancelAnimationFrame(raf);
  }, [showAdd, showAddPaid]);

  /* Initialize editing cost when editingPaidSpot changes */
  useEffect(() => {
    if (editingPaidSpot) {
      setEditingCost(editingPaidSpot.cost.toString());
    } else {
      setEditingCost('');
    }
  }, [editingPaidSpot]);

  /* Geocode */
  async function handleSearch() {
    if (!searchText.trim()) return toast.error('Please enter an address or postcode');
    setSearching(true);
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          searchText.trim()
        )}&limit=1`
      );
      const [hit] = (await r.json()) as Array<{ lat: string; lon: string }>;
      if (!hit) return toast.error('Location not found');
      setSearchLocation({ lat: +hit.lat, lng: +hit.lon });
    } catch {
      toast.error('Geocoding failed');
    } finally {
      setSearching(false);
    }
  }

  /* Handle form location search - zooms map */
  function handleFormLocationSearch(lat: number, lng: number) {
    setFormZoomLocation({ lat, lng });
    // Also update map ref directly for immediate effect
    if (mapRef.current) {
      mapRef.current.setView([lat, lng], 16, { animate: true });
    }
  }

  /* Add new spot */
  async function handleSave() {
    if (!newSpot.name || !newSpot.latitude || !newSpot.longitude)
      return toast.error('Name and location are required');
    const { data, error } = await supabase
      .from('parking_spots')
      .insert(newSpot)
      .select('*')
      .single();
    if (error) return toast.error(error.message);
    setSpots((p) => [...p, data]);
    toast.success('Parking spot added');
    setNewSpot({
      name: '',
      address: '',
      latitude: 0,
      longitude: 0,
      type: 'public',
      notes: '',
      added_by: null,
    });
    setShowAdd(false);
    setFormZoomLocation(null);
  }

  /* Add new paid parking */
  async function handleSavePaid() {
    const costValue = parseFloat(newPaidSpot.cost);
    
    if (!newPaidSpot.name || !newPaidSpot.latitude || !newPaidSpot.longitude)
      return toast.error('Name and location are required');
    if (isNaN(costValue) || costValue <= 0)
      return toast.error('Please enter a valid cost');
    if (newPaidSpot.duration_value <= 0)
      return toast.error('Please enter a valid duration');

    const insertData = {
      ...newPaidSpot,
      cost: costValue, // Convert to number for database
    };

    const { data, error } = await supabase
      .from('parking_purchased')
      .insert(insertData)
      .select('*')
      .single();
    if (error) return toast.error(error.message);
    setPaidSpots((p) => [...p, data as PaidParking]);
    toast.success('Paid parking added');
    setNewPaidSpot({
      name: '',
      address: '',
      latitude: 0,
      longitude: 0,
      type: 'paid',
      notes: '',
      cost: '',
      duration_value: 60,
      duration_unit: 'minutes',
      parking_date: getTodayDate(),
      vehicle: '',
      added_by: null,
    });
    setShowAddPaid(false);
    setFormZoomLocation(null);
  }

  /* Update paid parking */
  async function handleUpdatePaid() {
    if (!editingPaidSpot) return;
    
    const costValue = parseFloat(editingCost);
    
    if (!editingPaidSpot.name || !editingPaidSpot.latitude || !editingPaidSpot.longitude)
      return toast.error('Name and location are required');
    if (isNaN(costValue) || costValue <= 0)
      return toast.error('Please enter a valid cost');
    if (editingPaidSpot.duration_value <= 0)
      return toast.error('Please enter a valid duration');

    const { error } = await supabase
      .from('parking_purchased')
      .update({
        name: editingPaidSpot.name,
        address: editingPaidSpot.address,
        latitude: editingPaidSpot.latitude,
        longitude: editingPaidSpot.longitude,
        notes: editingPaidSpot.notes,
        cost: costValue, // Use parsed number
        duration_value: editingPaidSpot.duration_value,
        duration_unit: editingPaidSpot.duration_unit,
        parking_date: editingPaidSpot.parking_date,
        vehicle: editingPaidSpot.vehicle,
      })
      .eq('id', editingPaidSpot.id);

    if (error) return toast.error(error.message);

    const updatedSpot = { ...editingPaidSpot, cost: costValue };
    setPaidSpots((p) =>
      p.map((s) => (s.id === editingPaidSpot.id ? updatedSpot : s))
    );
    toast.success('Paid parking updated');
    setEditingPaidSpot(null);
    setEditingCost('');
    setFormZoomLocation(null);
  }

  /* Delete spot */
  async function handleDelete(id: string) {
    const { error } = await supabase.from('parking_spots').delete().eq('id', id);
    if (error) return toast.error('Failed to delete parking spot');
    setSpots((p) => p.filter((s) => s.id !== id));
    toast.success('Parking spot deleted');
  }

  /* Delete paid parking */
  async function handleDeletePaid(id: string) {
    const { error } = await supabase.from('parking_purchased').delete().eq('id', id);
    if (error) return toast.error('Failed to delete paid parking');
    setPaidSpots((p) => p.filter((s) => s.id !== id));
    toast.success('Paid parking deleted');
  }

  /**
   * Open Google Maps with the given address or coordinates
   */
  function openGoogleMaps(spot: Spot | PaidParking) {
    let url: string;
    if (spot.address && spot.address.trim()) {
      const encoded = encodeURIComponent(spot.address.trim());
      url = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
    } else {
      url = `https://www.google.com/maps/search/?api=1&query=${spot.latitude},${spot.longitude}`;
    }
    window.open(url, '_blank');
  }

  // Stats
  const totalSpots = spots.length;
  const publicSpots = spots.filter((s) => s.type === 'public').length;
  const permitSpots = spots.filter((s) => s.type === 'permit').length;
  const privateSpots = spots.filter((s) => s.type === 'private').length;
  const totalPaidSpots = paidSpots.length;

  // Check if any add/edit form is open for map click handling
  const isAddingOrEditing = showAdd || showAddPaid || editingPaidSpot !== null;

  return (
    <div className={`relative isolate min-h-screen w-full transition-colors duration-700 ${palette.text}`}>
      <section
        ref={sectionRef as any}
        className={`relative flex min-h-screen w-full flex-col gap-6 md:gap-8 px-6 py-12 transition-opacity duration-700 lg:px-16 xl:px-24 ${
          visible ? 'motion-safe:animate-[hero3-intro_1s_cubic-bezier(.22,.68,0,1)_forwards]' : 'opacity-0'
        }`}
      >
        {/* Header */}
        <header className={`rounded-3xl p-6 transition ${palette.card}`}>
          <div className="flex items-center justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <span
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-1 text-[10px] font-semibold uppercase tracking-[0.4em] ${palette.accent}`}
                >
                  <Shield className="h-4 w-4" />
                  Parking Management
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <StatsCard title="Total Spots" value={totalSpots.toString()} icon={<Car className="h-6 w-6" />} palette={palette} />
          <StatsCard title="Public" value={publicSpots.toString()} icon={<Building2 className="h-6 w-6" />} palette={palette} />
          <StatsCard title="Permit Required" value={permitSpots.toString()} icon={<Navigation className="h-6 w-6" />} palette={palette} />
          <StatsCard title="Private" value={privateSpots.toString()} icon={<MapPin className="h-6 w-6" />} palette={palette} />
          <StatsCard title="Paid History" value={totalPaidSpots.toString()} icon={<PoundSterling className="h-6 w-6" />} palette={palette} />
        </div>

        {/* Search & Controls */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <Search className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">Location Search</h2>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-3 sm:space-y-0 sm:space-x-4 w-full lg:w-auto">
              <div className="relative w-full sm:w-80">
                <Search className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`} size={18} />
                <input
                  type="text"
                  placeholder="Enter Full Postcode..."
                  className={`pl-10 pr-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent w-full text-current placeholder-white/60 dark:placeholder-white/60`}
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                />
              </div>
              <Button variant="primary" onClick={handleSearch} disabled={searching} className="w-full sm:w-auto">
                {searching ? 'Searching...' : 'Find Location'}
              </Button>
            </div>
          </div>

          {/* Add Buttons */}
          <div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-4">
            <Button
              variant="secondary"
              onClick={() => {
                setShowAdd(!showAdd);
                setShowAddPaid(false);
                setEditingPaidSpot(null);
                setFormZoomLocation(null);
              }}
              leftIcon={<Plus size={18} />}
              className="w-full sm:w-auto"
            >
              {showAdd ? 'Cancel' : 'Add New Parking Spot'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setShowAddPaid(!showAddPaid);
                setShowAdd(false);
                setEditingPaidSpot(null);
                setFormZoomLocation(null);
              }}
              leftIcon={<Plus size={18} />}
              className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {showAddPaid ? 'Cancel' : 'Add Paid Parking'}
            </Button>
          </div>
        </div>

        {/* Nearest Spots */}
        {searchLocation && (
          <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
            <div className="flex items-center space-x-3 mb-6">
              <div className={`p-2 rounded-lg ${palette.accent}`}>
                <MapPin className="h-6 w-6" />
              </div>
              <h2 className="text-2xl font-bold">Nearest Parking Spots</h2>
              <span className="px-3 py-1 rounded-full text-xs font-medium border bg-blue-500/15 text-blue-400 border-blue-500/30">
                Blue Pins
              </span>
            </div>

            {nearestSpots.length === 0 ? (
              <div className="text-center py-12">
                <Car className="h-16 w-16 mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">No parking spots nearby</h3>
                <p className={palette.subtle}>Try searching in a different area or add new parking spots.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {nearestSpots.map((spot) => {
                  const distance = getDistanceMeters(searchLocation, {
                    lat: spot.latitude,
                    lng: spot.longitude,
                  });
                  return (
                    <ParkingSpotCard
                      key={spot.id}
                      spot={spot}
                      distance={distance}
                      onView={() => {
                        mapRef.current?.setView([spot.latitude, spot.longitude], 16, { animate: true });
                        const marker = markerRefs.current[spot.id];
                        if (marker) marker.openPopup();
                      }}
                      onDirections={() => openGoogleMaps(spot)}
                      onDelete={() => handleDelete(spot.id)}
                      palette={palette}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Nearest Paid Parking Spots */}
        {searchLocation && (
          <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
            <div className="flex items-center space-x-3 mb-6">
              <div className="p-2 rounded-lg bg-emerald-500/15">
                <PoundSterling className="h-6 w-6 text-emerald-400" />
              </div>
              <h2 className="text-2xl font-bold">Nearest Paid Parking History</h2>
              <span className="px-3 py-1 rounded-full text-xs font-medium border bg-emerald-500/15 text-emerald-400 border-emerald-500/30">
                Green Pins
              </span>
            </div>

            {nearestPaidSpots.length === 0 ? (
              <div className="text-center py-12">
                <PoundSterling className="h-16 w-16 mx-auto mb-4 text-emerald-400" />
                <h3 className="text-xl font-semibold mb-2">No paid parking nearby</h3>
                <p className={palette.subtle}>Try searching in a different area or add paid parking history.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {nearestPaidSpots.map((spot) => {
                  const distance = getDistanceMeters(searchLocation, {
                    lat: spot.latitude,
                    lng: spot.longitude,
                  });
                  return (
                    <PaidParkingCard
                      key={spot.id}
                      spot={spot}
                      distance={distance}
                      onView={() => {
                        mapRef.current?.setView([spot.latitude, spot.longitude], 16, { animate: true });
                        const marker = paidMarkerRefs.current[spot.id];
                        if (marker) marker.openPopup();
                      }}
                      onDirections={() => openGoogleMaps(spot)}
                      onEdit={() => {
                        setEditingPaidSpot(spot);
                        setShowAdd(false);
                        setShowAddPaid(false);
                        setFormZoomLocation(null);
                      }}
                      onDelete={() => handleDeletePaid(spot.id)}
                      palette={palette}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Add New Spot (inline form) */}
        {showAdd && (
          <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className={`p-2 rounded-lg ${palette.accent}`}>
                  <Plus className="h-6 w-6" />
                </div>
                <h2 className="text-2xl font-bold">Add New Parking Spot</h2>
              </div>
              <Button
                variant="ghost"
                onClick={() => {
                  setShowAdd(false);
                  setNewSpot({
                    name: '',
                    address: '',
                    latitude: 0,
                    longitude: 0,
                    type: 'public',
                    notes: '',
                    added_by: null,
                  });
                  setFormZoomLocation(null);
                }}
                leftIcon={<X size={18} />}
                className="hover:bg-white/5"
              >
                Cancel
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <FormInput
                  label="Spot Name"
                  value={newSpot.name}
                  onChange={(value) => setNewSpot((p) => ({ ...p, name: value }))}
                  placeholder="e.g. Main Office Parking"
                  required
                  palette={palette}
                />

                <FormInput
                  label="Address"
                  value={newSpot.address}
                  onChange={(value) => setNewSpot((p) => ({ ...p, address: value }))}
                  placeholder="e.g. 123 Example Street, City"
                  palette={palette}
                />

                <FormSelect
                  label="Parking Type"
                  value={newSpot.type}
                  onChange={(value) => setNewSpot((p) => ({ ...p, type: value as Spot['type'] }))}
                  options={[
                    { value: 'public', label: 'Public' },
                    { value: 'permit', label: 'Permit Required' },
                    { value: 'private', label: 'Private' },
                  ]}
                  required
                  palette={palette}
                />
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-sm font-medium">Notes</label>
                  <textarea
                    value={newSpot.notes || ''}
                    onChange={(e) => setNewSpot((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Any special instructions or details..."
                    rows={4}
                    className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60 resize-none`}
                  />
                </div>

                <div className={`rounded-lg p-4 border ${palette.border} ${palette.card} space-y-3`}>
                  <p className={`text-sm ${palette.text}`}>
                    <strong>Location:</strong> Search to zoom map, then click to set exact position
                  </p>
                  <LocationSearchBox onLocationFound={handleFormLocationSearch} palette={palette} />
                  <p className={`text-xs font-mono ${palette.subtle}`}>
                    Coordinates: {newSpot.latitude.toFixed(6)}, {newSpot.longitude.toFixed(6)}
                  </p>
                </div>

                <Button
                  variant="primary"
                  onClick={handleSave}
                  disabled={!newSpot.name || !newSpot.latitude}
                  className="w-full"
                  leftIcon={<Plus size={18} />}
                >
                  Add Parking Spot
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Add Paid Parking (inline form) */}
        {showAddPaid && (
          <div className={`rounded-3xl border p-8 transition border-emerald-500/30 ${palette.card}`}>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-lg bg-emerald-500/15">
                  <PoundSterling className="h-6 w-6 text-emerald-400" />
                </div>
                <h2 className="text-2xl font-bold">Add Paid Parking</h2>
              </div>
              <Button
                variant="ghost"
                onClick={() => {
                  setShowAddPaid(false);
                  setNewPaidSpot({
                    name: '',
                    address: '',
                    latitude: 0,
                    longitude: 0,
                    type: 'paid',
                    notes: '',
                    cost: '',
                    duration_value: 60,
                    duration_unit: 'minutes',
                    parking_date: getTodayDate(),
                    vehicle: '',
                    added_by: null,
                  });
                  setFormZoomLocation(null);
                }}
                leftIcon={<X size={18} />}
                className="hover:bg-white/5"
              >
                Cancel
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <FormInput
                  label="Spot Name"
                  value={newPaidSpot.name}
                  onChange={(value) => setNewPaidSpot((p) => ({ ...p, name: value }))}
                  placeholder="e.g. City Centre Car Park"
                  required
                  palette={palette}
                />

                <FormInput
                  label="Address"
                  value={newPaidSpot.address || ''}
                  onChange={(value) => setNewPaidSpot((p) => ({ ...p, address: value }))}
                  placeholder="e.g. 123 Example Street, City"
                  palette={palette}
                />

                <FormInput
                  label="Date"
                  type="date"
                  value={newPaidSpot.parking_date}
                  onChange={(value) => setNewPaidSpot((p) => ({ ...p, parking_date: value }))}
                  required
                  palette={palette}
                />

                <FormInput
                  label="Vehicle"
                  value={newPaidSpot.vehicle || ''}
                  onChange={(value) => setNewPaidSpot((p) => ({ ...p, vehicle: value }))}
                  placeholder="e.g. AB12 CDE"
                  palette={palette}
                />

                <FormInput
                  label="Cost (£)"
                  type="text"
                  value={newPaidSpot.cost}
                  onChange={(value) => {
                    // Allow only valid decimal number input
                    if (value === '' || /^\d*\.?\d*$/.test(value)) {
                      setNewPaidSpot((p) => ({ ...p, cost: value }));
                    }
                  }}
                  placeholder="e.g. 5.50"
                  required
                  palette={palette}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormInput
                    label="Duration"
                    type="number"
                    value={newPaidSpot.duration_value.toString()}
                    onChange={(value) => setNewPaidSpot((p) => ({ ...p, duration_value: parseInt(value) || 0 }))}
                    placeholder="e.g. 60"
                    required
                    min="1"
                    palette={palette}
                  />
                  <FormSelect
                    label="Unit"
                    value={newPaidSpot.duration_unit}
                    onChange={(value) => setNewPaidSpot((p) => ({ ...p, duration_unit: value as 'minutes' | 'hours' }))}
                    options={[
                      { value: 'minutes', label: 'Minutes' },
                      { value: 'hours', label: 'Hours' },
                    ]}
                    required
                    palette={palette}
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-sm font-medium">Notes</label>
                  <textarea
                    value={newPaidSpot.notes || ''}
                    onChange={(e) => setNewPaidSpot((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Any special notes about this parking..."
                    rows={4}
                    className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60 resize-none`}
                  />
                </div>

                <div className={`rounded-lg p-4 border border-emerald-500/30 ${palette.card} space-y-3`}>
                  <p className={`text-sm ${palette.text}`}>
                    <strong>Location:</strong> Search to zoom map, then click to set exact position
                  </p>
                  <LocationSearchBox onLocationFound={handleFormLocationSearch} palette={palette} />
                  <p className={`text-xs font-mono ${palette.subtle}`}>
                    Coordinates: {newPaidSpot.latitude.toFixed(6)}, {newPaidSpot.longitude.toFixed(6)}
                  </p>
                </div>

                <Button
                  variant="primary"
                  onClick={handleSavePaid}
                  disabled={!newPaidSpot.name || !newPaidSpot.latitude || !newPaidSpot.cost || parseFloat(newPaidSpot.cost) <= 0}
                  className="w-full bg-emerald-600 hover:bg-emerald-700"
                  leftIcon={<Plus size={18} />}
                >
                  Add Paid Parking
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Edit Paid Parking (inline form) */}
        {editingPaidSpot && (
          <div className={`rounded-3xl border p-8 transition border-amber-500/30 ${palette.card}`}>
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-lg bg-amber-500/15">
                  <Edit className="h-6 w-6 text-amber-400" />
                </div>
                <h2 className="text-2xl font-bold">Edit Paid Parking</h2>
              </div>
              <Button
                variant="ghost"
                onClick={() => {
                  setEditingPaidSpot(null);
                  setEditingCost('');
                  setFormZoomLocation(null);
                }}
                leftIcon={<X size={18} />}
                className="hover:bg-white/5"
              >
                Cancel
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-4">
                <FormInput
                  label="Spot Name"
                  value={editingPaidSpot.name}
                  onChange={(value) => setEditingPaidSpot((p) => p ? { ...p, name: value } : null)}
                  placeholder="e.g. City Centre Car Park"
                  required
                  palette={palette}
                />

                <FormInput
                  label="Address"
                  value={editingPaidSpot.address || ''}
                  onChange={(value) => setEditingPaidSpot((p) => p ? { ...p, address: value } : null)}
                  placeholder="e.g. 123 Example Street, City"
                  palette={palette}
                />

                <FormInput
                  label="Date"
                  type="date"
                  value={editingPaidSpot.parking_date}
                  onChange={(value) => setEditingPaidSpot((p) => p ? { ...p, parking_date: value } : null)}
                  required
                  palette={palette}
                />

                <FormInput
                  label="Vehicle"
                  value={editingPaidSpot.vehicle || ''}
                  onChange={(value) => setEditingPaidSpot((p) => p ? { ...p, vehicle: value } : null)}
                  placeholder="e.g. AB12 CDE"
                  palette={palette}
                />

                <FormInput
                  label="Cost (£)"
                  type="text"
                  value={editingCost}
                  onChange={(value) => {
                    // Allow only valid decimal number input
                    if (value === '' || /^\d*\.?\d*$/.test(value)) {
                      setEditingCost(value);
                    }
                  }}
                  placeholder="e.g. 5.50"
                  required
                  palette={palette}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormInput
                    label="Duration"
                    type="number"
                    value={editingPaidSpot.duration_value.toString()}
                    onChange={(value) => setEditingPaidSpot((p) => p ? { ...p, duration_value: parseInt(value) || 0 } : null)}
                    placeholder="e.g. 60"
                    required
                    min="1"
                    palette={palette}
                  />
                  <FormSelect
                    label="Unit"
                    value={editingPaidSpot.duration_unit}
                    onChange={(value) => setEditingPaidSpot((p) => p ? { ...p, duration_unit: value as 'minutes' | 'hours' } : null)}
                    options={[
                      { value: 'minutes', label: 'Minutes' },
                      { value: 'hours', label: 'Hours' },
                    ]}
                    required
                    palette={palette}
                  />
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-sm font-medium">Notes</label>
                  <textarea
                    value={editingPaidSpot.notes || ''}
                    onChange={(e) => setEditingPaidSpot((p) => p ? { ...p, notes: e.target.value } : null)}
                    placeholder="Any special notes about this parking..."
                    rows={4}
                    className={`w-full px-4 py-3 rounded-lg focus:ring-2 focus:ring-white/30 focus:border-transparent transition border ${palette.border} bg-transparent text-current placeholder-white/60 dark:placeholder-white/60 resize-none`}
                  />
                </div>

                <div className={`rounded-lg p-4 border border-amber-500/30 ${palette.card} space-y-3`}>
                  <p className={`text-sm ${palette.text}`}>
                    <strong>Location:</strong> Search to zoom map, then click to update position
                  </p>
                  <LocationSearchBox onLocationFound={handleFormLocationSearch} palette={palette} />
                  <p className={`text-xs font-mono ${palette.subtle}`}>
                    Coordinates: {editingPaidSpot.latitude.toFixed(6)}, {editingPaidSpot.longitude.toFixed(6)}
                  </p>
                </div>

                <Button
                  variant="primary"
                  onClick={handleUpdatePaid}
                  disabled={!editingPaidSpot.name || !editingPaidSpot.latitude || !editingCost || parseFloat(editingCost) <= 0}
                  className="w-full bg-amber-600 hover:bg-amber-700"
                  leftIcon={<Edit size={18} />}
                >
                  Update Paid Parking
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Map Section */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex items-center space-x-3 mb-6">
            <div className={`p-2 rounded-lg ${palette.accent}`}>
              <Navigation className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold">Interactive Map</h2>
            <div className="flex items-center space-x-2 ml-4">
              <span className="px-2 py-1 rounded text-xs font-medium bg-blue-500/15 text-blue-400 border border-blue-500/30">
                Blue = Parking Spots
              </span>
              <span className="px-2 py-1 rounded text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Green = Paid Parking
              </span>
            </div>
            {isAddingOrEditing && (
              <div className="ml-auto">
                <div className="rounded-lg px-3 py-2 border border-amber-500/30 bg-amber-500/15">
                  <p className="text-amber-400 text-sm font-medium">
                    Click anywhere on the map to set parking location
                  </p>
                </div>
              </div>
            )}
          </div>

          <div
            ref={mapContainerRef}
            className="relative z-0 h-[70vh] rounded-xl overflow-hidden"
          >
            <MapContainer
              center={[51.509865, -0.118092]}
              zoom={11}
              style={{ height: '100%', width: '100%' }}
              whenCreated={(map) => {
                mapRef.current = map;
                map.scrollWheelZoom.enable();
                map.touchZoom.enable();
                setTimeout(() => map.invalidateSize(), 0);
              }}
              scrollWheelZoom={true}
              touchZoom={true}
              zoomControl={true}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />

              {/* Regular Parking Markers (Blue) */}
              {spots.map((s) => (
                <Marker
                  key={s.id}
                  position={[s.latitude, s.longitude]}
                  icon={blueIcon}
                  ref={(ref: L.Marker | null) => {
                    if (ref) {
                      markerRefs.current[s.id] = ref;
                    }
                  }}
                >
                  <Popup>
                    <div className="p-3 min-w-[220px]">
                      <h3 className="font-semibold mb-2"> {s.name} </h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="opacity-70">Type:</span>
                          <span
                            className={`px-2 py-1 rounded text-xs font-medium ${
                              s.type === 'public'
                                ? 'bg-emerald-100 text-emerald-800'
                                : s.type === 'permit'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {s.type.charAt(0).toUpperCase() + s.type.slice(1)}
                          </span>
                        </div>
                        {s.address && (
                          <div>
                            <span className="opacity-70">Address:</span>
                            <p className="mt-1">{s.address}</p>
                          </div>
                        )}
                        {s.notes && (
                          <div>
                            <span className="opacity-70">Notes:</span>
                            <p className="mt-1 italic">{s.notes}</p>
                          </div>
                        )}
                      </div>
                      <div className="mt-3 pt-3 border-t space-y-2">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => openGoogleMaps(s)}
                          leftIcon={<Navigation size={14} />}
                          className="w-full"
                        >
                          Get Directions
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleDelete(s.id)}
                          leftIcon={<Trash2 size={14} />}
                          className="w-full bg-red-600 hover:bg-red-700"
                        >
                          Delete Spot
                        </Button>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {/* Paid Parking Markers (Green) */}
              {paidSpots.map((s) => (
                <Marker
                  key={`paid-${s.id}`}
                  position={[s.latitude, s.longitude]}
                  icon={greenIcon}
                  ref={(ref: L.Marker | null) => {
                    if (ref) {
                      paidMarkerRefs.current[s.id] = ref;
                    }
                  }}
                >
                  <Popup>
                    <div className="p-3 min-w-[220px]">
                      <h3 className="font-semibold mb-2"> {s.name} </h3>
                      <div className="space-y-2 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="opacity-70">Type:</span>
                          <span className="px-2 py-1 rounded text-xs font-medium bg-emerald-100 text-emerald-800">
                            PAID
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="opacity-70">Date:</span>
                          <span>{new Date(s.parking_date).toLocaleDateString('en-GB')}</span>
                        </div>
                        {s.vehicle && (
                          <div className="flex items-center justify-between">
                            <span className="opacity-70">Vehicle:</span>
                            <span className="font-medium">{s.vehicle}</span>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="opacity-70">Cost:</span>
                          <span className="font-semibold text-emerald-700">£{Number(s.cost).toFixed(2)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="opacity-70">Duration:</span>
                          <span>{s.duration_value} {s.duration_unit}</span>
                        </div>
                        {s.address && (
                          <div>
                            <span className="opacity-70">Address:</span>
                            <p className="mt-1">{s.address}</p>
                          </div>
                        )}
                        {s.notes && (
                          <div>
                            <span className="opacity-70">Notes:</span>
                            <p className="mt-1 italic">{s.notes}</p>
                          </div>
                        )}
                      </div>
                      <div className="mt-3 pt-3 border-t space-y-2">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => openGoogleMaps(s)}
                          leftIcon={<Navigation size={14} />}
                          className="w-full"
                        >
                          Get Directions
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            setEditingPaidSpot(s);
                            setShowAdd(false);
                            setShowAddPaid(false);
                            setFormZoomLocation(null);
                          }}
                          leftIcon={<Edit size={14} />}
                          className="w-full bg-amber-600 hover:bg-amber-700"
                        >
                          Edit
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleDeletePaid(s.id)}
                          leftIcon={<Trash2 size={14} />}
                          className="w-full bg-red-600 hover:bg-red-700"
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {searchLocation && <RecenterMap position={searchLocation} />}
              {formZoomLocation && <ZoomToLocation position={formZoomLocation} />}
              
              {/* Location selector for adding/editing */}
              {showAdd && (
                <LocationSelector onClick={(ll) => setNewSpot((p) => ({ ...p, latitude: ll.lat, longitude: ll.lng }))} />
              )}
              {showAddPaid && (
                <LocationSelector onClick={(ll) => setNewPaidSpot((p) => ({ ...p, latitude: ll.lat, longitude: ll.lng }))} />
              )}
              {editingPaidSpot && (
                <LocationSelector onClick={(ll) => setEditingPaidSpot((p) => p ? { ...p, latitude: ll.lat, longitude: ll.lng } : null)} />
              )}
            </MapContainer>
          </div>
        </div>

        {/* Paid Parking History (List View) - Now below the map */}
        <div className={`rounded-3xl border p-8 transition ${palette.border} ${palette.card}`}>
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between mb-6 space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-3">
              <div className="p-2 rounded-lg bg-emerald-500/15">
                <PoundSterling className="h-6 w-6 text-emerald-400" />
              </div>
              <h2 className="text-2xl font-bold">Paid Parking History</h2>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${palette.accent}`}>
                {filteredAndSortedPaidSpots.length} records
              </span>
            </div>

            {/* Search and Sort Controls */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-3 sm:space-y-0 sm:space-x-4 w-full lg:w-auto">
              {/* Search Bar */}
              <div className="relative w-full sm:w-64">
                <Search className={`absolute left-3 top-1/2 -translate-y-1/2 ${palette.subtle}`} size={16} />
                <input
                  type="text"
                  placeholder="Search history..."
                  className={`pl-9 pr-4 py-2 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent w-full text-sm text-current placeholder-white/60 dark:placeholder-white/60`}
                  value={historySearchText}
                  onChange={(e) => setHistorySearchText(e.target.value)}
                />
              </div>

              {/* Sort By Dropdown */}
              <div className="flex items-center space-x-2">
                <ArrowUpDown className={`${palette.subtle}`} size={16} />
                <span className={`text-sm ${palette.subtle}`}>Sort by:</span>
                <select
                  value={`${historySortField}-${historySortDirection}`}
                  onChange={(e) => {
                    const [field, direction] = e.target.value.split('-') as [SortField, SortDirection];
                    setHistorySortField(field);
                    setHistorySortDirection(direction);
                  }}
                  className={`px-3 py-2 rounded-lg focus:ring-2 focus:ring-white/30 transition border ${palette.border} bg-transparent text-sm text-current`}
                >
                  <option value="parking_date-desc" className="text-black">Date (Newest)</option>
                  <option value="parking_date-asc" className="text-black">Date (Oldest)</option>
                  <option value="address-asc" className="text-black">Address (A-Z)</option>
                  <option value="address-desc" className="text-black">Address (Z-A)</option>
                  <option value="cost-desc" className="text-black">Cost (High-Low)</option>
                  <option value="cost-asc" className="text-black">Cost (Low-High)</option>
                  <option value="duration-desc" className="text-black">Duration (Long-Short)</option>
                  <option value="duration-asc" className="text-black">Duration (Short-Long)</option>
                  <option value="vehicle-asc" className="text-black">Vehicle (A-Z)</option>
                  <option value="vehicle-desc" className="text-black">Vehicle (Z-A)</option>
                </select>
              </div>
            </div>
          </div>

          {filteredAndSortedPaidSpots.length === 0 ? (
            <div className="text-center py-12">
              <PoundSterling className="h-16 w-16 mx-auto mb-4 text-emerald-400" />
              <h3 className="text-xl font-semibold mb-2">
                {historySearchText ? 'No matching records' : 'No paid parking history'}
              </h3>
              <p className={palette.subtle}>
                {historySearchText
                  ? 'Try a different search term.'
                  : 'Add your first paid parking record to track expenses.'}
              </p>
            </div>
          ) : (
            <>
              {/* Table/List View */}
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className={`border-b ${palette.border}`}>
                      <th className={`text-left py-3 px-2 text-sm font-semibold ${palette.subtle}`}>Info</th>
                      <th className={`text-left py-3 px-2 text-sm font-semibold ${palette.subtle}`}>Address</th>
                      <th className={`text-left py-3 px-2 text-sm font-semibold ${palette.subtle}`}>Date</th>
                      <th className={`text-left py-3 px-2 text-sm font-semibold ${palette.subtle}`}>Vehicle</th>
                      <th className={`text-right py-3 px-2 text-sm font-semibold ${palette.subtle}`}>Cost</th>
                      <th className={`text-left py-3 px-2 text-sm font-semibold ${palette.subtle}`}>Duration</th>
                      <th className={`text-right py-3 px-2 text-sm font-semibold ${palette.subtle}`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedPaidSpots.map((spot) => (
                      <tr
                        key={spot.id}
                        className={`border-b ${palette.border} hover:bg-white/5 transition`}
                      >
                        {/* Info Button */}
                        <td className="py-3 px-2">
                          <button
                            onClick={() => setSelectedPaidSpot(spot)}
                            className="p-2 rounded-lg hover:bg-emerald-500/15 transition"
                            title="View details"
                          >
                            <Info className="h-5 w-5 text-emerald-400" />
                          </button>
                        </td>

                        {/* Address */}
                        <td className="py-3 px-2">
                          <div className="max-w-[200px]">
                            <p className="font-medium truncate" title={spot.name}>
                              {spot.name}
                            </p>
                            {spot.address && (
                              <p className={`text-xs ${palette.subtle} truncate`} title={spot.address}>
                                {spot.address}
                              </p>
                            )}
                          </div>
                        </td>

                        {/* Date */}
                        <td className="py-3 px-2">
                          <span className="text-sm whitespace-nowrap">
                            {formatDateDDMMYYYY(spot.parking_date)}
                          </span>
                        </td>

                        {/* Vehicle */}
                        <td className="py-3 px-2">
                          <span className="text-sm font-medium">
                            {spot.vehicle || '-'}
                          </span>
                        </td>

                        {/* Cost */}
                        <td className="py-3 px-2 text-right">
                          <span className="text-sm font-semibold text-emerald-400">
                            £{Number(spot.cost).toFixed(2)}
                          </span>
                        </td>

                        {/* Duration */}
                        <td className="py-3 px-2">
                          <span className="text-sm whitespace-nowrap">
                            {formatDurationShort(spot.duration_value, spot.duration_unit)}
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="py-3 px-2">
                          <div className="flex items-center justify-end space-x-1">
                            <button
                              onClick={() => {
                                mapRef.current?.setView([spot.latitude, spot.longitude], 16, { animate: true });
                                const marker = paidMarkerRefs.current[spot.id];
                                if (marker) marker.openPopup();
                              }}
                              className="p-2 rounded-lg hover:bg-white/10 transition"
                              title="View on map"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => openGoogleMaps(spot)}
                              className="p-2 rounded-lg hover:bg-white/10 transition"
                              title="Get directions"
                            >
                              <Navigation className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                setEditingPaidSpot(spot);
                                setShowAdd(false);
                                setShowAddPaid(false);
                                setFormZoomLocation(null);
                              }}
                              className="p-2 rounded-lg hover:bg-white/10 transition"
                              title="Edit"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleDeletePaid(spot.id)}
                              className="p-2 rounded-lg hover:bg-red-500/15 transition text-red-400"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className={`flex items-center justify-between pt-6 mt-4 border-t ${palette.border}`}>
                  <p className={`text-sm ${palette.subtle}`}>
                    Showing {((historyCurrentPage - 1) * ITEMS_PER_PAGE) + 1} to{' '}
                    {Math.min(historyCurrentPage * ITEMS_PER_PAGE, filteredAndSortedPaidSpots.length)} of{' '}
                    {filteredAndSortedPaidSpots.length} records
                  </p>

                  <div className="flex items-center space-x-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setHistoryCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={historyCurrentPage === 1}
                      className="hover:bg-white/5"
                      leftIcon={<ChevronLeft size={16} />}
                    >
                      Previous
                    </Button>

                    <div className="flex items-center space-x-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1)
                        .filter((page) => {
                          // Show first page, last page, current page, and pages around current
                          if (page === 1 || page === totalPages) return true;
                          if (Math.abs(page - historyCurrentPage) <= 1) return true;
                          return false;
                        })
                        .map((page, idx, arr) => {
                          // Add ellipsis if there's a gap
                          const prevPage = arr[idx - 1];
                          const showEllipsis = prevPage && page - prevPage > 1;

                          return (
                            <React.Fragment key={page}>
                              {showEllipsis && (
                                <span className={`px-2 ${palette.subtle}`}>...</span>
                              )}
                              <button
                                onClick={() => setHistoryCurrentPage(page)}
                                className={`px-3 py-1 rounded-lg text-sm font-medium transition ${
                                  page === historyCurrentPage
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : 'hover:bg-white/5'
                                }`}
                              >
                                {page}
                              </button>
                            </React.Fragment>
                          );
                        })}
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setHistoryCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={historyCurrentPage === totalPages}
                      className="hover:bg-white/5"
                      rightIcon={<ChevronRight size={16} />}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Detail Modal */}
      {selectedPaidSpot && (
        <PaidParkingDetailModal
          spot={selectedPaidSpot}
          onClose={() => setSelectedPaidSpot(null)}
          onView={() => {
            mapRef.current?.setView([selectedPaidSpot.latitude, selectedPaidSpot.longitude], 16, { animate: true });
            const marker = paidMarkerRefs.current[selectedPaidSpot.id];
            if (marker) marker.openPopup();
          }}
          onEdit={() => {
            setEditingPaidSpot(selectedPaidSpot);
            setShowAdd(false);
            setShowAddPaid(false);
            setFormZoomLocation(null);
          }}
          onDelete={() => handleDeletePaid(selectedPaidSpot.id)}
          onDirections={() => openGoogleMaps(selectedPaidSpot)}
          palette={palette}
        />
      )}
    </div>
  );
}

export default ParkingManager;