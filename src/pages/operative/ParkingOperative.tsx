// ────────────────────────────────────────────────────────────────
// src/pages/operative/ParkingOperative.tsx
// ────────────────────────────────────────────────────────────────
import 'leaflet/dist/leaflet.css'; // ← Ensure Leaflet's CSS is imported once at the top
import React, { useState, useEffect, useRef } from 'react';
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
import type { Database } from '../../lib/database.types';

type Spot = Database['public']['Tables']['parking_spots']['Row'];

interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Haversine formula to calculate distance (in meters) between two coordinates.
 */
function getDistanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000; // Earth radius in meters
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const hav =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(hav), Math.sqrt(1 - hav));
  return R * c;
}

/**
 * Component to handle "click to place" marker when adding a new spot.
 */
function LocationSelector({ onClick }: { onClick: (latlng: LatLng) => void }) {
  useMapEvents({
    click(e) {
      onClick({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });
  return null;
}

/**
 * Component to recenter the map when searchLocation changes.
 */
function RecenterMap({ position }: { position: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView([position.lat, position.lng], 14, { animate: true });
    }
  }, [position, map]);
  return null;
}

export function ParkingOperative() {
  const [spots, setSpots] = useState<Spot[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [newSpot, setNewSpot] = useState<Omit<Spot, 'id' | 'created_at'>>({
    name: '',
    address: '',
    latitude: 0,
    longitude: 0,
    type: 'public',
    notes: '',
    added_by: null,
  });

  const [searchText, setSearchText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchLocation, setSearchLocation] = useState<LatLng | null>(null);
  const [nearestSpots, setNearestSpots] = useState<Spot[]>([]);

  // Ref to the map instance
  const mapRef = useRef<L.Map | null>(null);

  // Refs for each marker, keyed by spot ID
  const markerRefs = useRef<Record<string, L.Marker>>({});

  /* ─ Fetch all parking spots on mount ─ */
  useEffect(() => {
    supabase
      .from('parking_spots')
      .select('*')
      .then((res) => {
        if (res.error) {
          toast.error('Failed to load parking spots');
          return;
        }
        setSpots(res.data || []);
      })
      .catch(() => {
        toast.error('Failed to load parking spots');
      });
  }, []);

  /* ─ Calculate nearest spots when searchLocation or spots change ─ */
  useEffect(() => {
    if (searchLocation) {
      const withDistance = spots
        .map((s) => ({
          spot: s,
          distance: getDistanceMeters(searchLocation, {
            lat: s.latitude,
            lng: s.longitude,
          }),
        }))
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 5)
        .map((entry) => entry.spot);
      setNearestSpots(withDistance);
    } else {
      setNearestSpots([]);
    }
  }, [searchLocation, spots]);

  /**
   * Perform geocoding using Nominatim (OpenStreetMap) for the given address/postcode.
   */
  async function handleSearch() {
    if (!searchText.trim()) {
      toast.error('Please enter an address or postcode');
      return;
    }
    setSearching(true);
    try {
      const encoded = encodeURIComponent(searchText.trim());
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encoded}&limit=1`
      );
      const data: Array<{ lat: string; lon: string }> = await response.json();
      if (data.length === 0) {
        toast.error('Location not found');
        setSearching(false);
        return;
      }
      const { lat, lon } = data[0];
      const coords = { lat: parseFloat(lat), lng: parseFloat(lon) };
      setSearchLocation(coords);
    } catch {
      toast.error('Geocoding failed');
    } finally {
      setSearching(false);
    }
  }

  /* ─ Add a new parking spot ─ */
  async function handleSave() {
    if (!newSpot.name || !newSpot.latitude || !newSpot.longitude) {
      toast.error('Name and location are required');
      return;
    }
    const { data, error } = await supabase
      .from('parking_spots')
      .insert(newSpot)
      .select('*')
      .single();

    if (error) {
      toast.error(error.message);
      return;
    }

    setSpots((prev) => [...prev, data]);
    toast.success('Parking spot added');

    // reset form + hide it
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

    // If we have a searchLocation, re-calculate nearest after inserting
    if (searchLocation) {
      const dist = getDistanceMeters(searchLocation, {
        lat: data.latitude,
        lng: data.longitude,
      });
      setNearestSpots((prev) => {
        const newList = [...prev, data]
          .sort((a, b) =>
            getDistanceMeters(searchLocation, { lat: a.latitude, lng: a.longitude }) -
            getDistanceMeters(searchLocation, { lat: b.latitude, lng: b.longitude })
          )
          .slice(0, 5);
        return newList;
      });
    }
  }

  /* ─ When user clicks on map to set newSpot location ─ */
  function onMapClick(latlng: LatLng) {
    setNewSpot((prev) => ({ ...prev, latitude: latlng.lat, longitude: latlng.lng }));
  }

  /**
   * Open Google Maps with the given address or coordinates
   */
  function openGoogleMaps(spot: Spot) {
    let url: string;
    if (spot.address && spot.address.trim()) {
      // Use address if available
      const encoded = encodeURIComponent(spot.address.trim());
      url = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
    } else {
      // Fallback to coordinates
      url = `https://www.google.com/maps/search/?api=1&query=${spot.latitude},${spot.longitude}`;
    }
    window.open(url, '_blank');
  }

  /**
   * After first paint + every time the form is toggled,
   * force Leaflet to recalculate map size – fixes blank maps
   * on WebKit/Blink mobile when the container height changes.
   */
  useEffect(() => {
    const t = setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 120);
    return () => clearTimeout(t);
  }, [showAdd]);

  return (
    <div className="p-4 flex-1 flex flex-col overflow-auto bg-background">
      {/* ── Header & Search Bar ── */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-4">
        <h1 className="text-3xl font-bold text-white mb-2 md:mb-0">Parking Map</h1>

        <div className="flex w-full md:w-auto space-x-2 mb-2 md:mb-0">
          <input
            type="text"
            placeholder="Enter Full Postcode…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSearch();
            }}
            className="input flex-1"
          />
          <Button variant="primary" onClick={handleSearch} disabled={searching}>
            {searching ? 'Searching…' : 'Find'}
          </Button>
        </div>

        <Button
          variant="secondary"
          onClick={() => setShowAdd((prev) => !prev)}
          className="mt-2 md:mt-0"
        >
          {showAdd ? 'Cancel' : 'Add Parking Spot'}
        </Button>
      </div>

      {/* ── Add Parking Spot Form (Inline) ── */}
      {showAdd && (
        <div className="mb-6 bg-card rounded-lg border border-border p-6 space-y-4">
          <h2 className="text-xl font-semibold text-white">New Parking Spot</h2>

          <div>
            <label className="block text-sm mb-1 text-white">Name</label>
            <input
              type="text"
              placeholder="e.g. Main Office Lot"
              className="input w-full"
              value={newSpot.name}
              onChange={(e) =>
                setNewSpot((prev) => ({ ...prev, name: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="block text-sm mb-1 text-white">Address</label>
            <input
              type="text"
              placeholder="e.g. 123 Example St, City..."
              className="input w-full"
              value={newSpot.address}
              onChange={(e) =>
                setNewSpot((prev) => ({ ...prev, address: e.target.value }))
              }
            />
          </div>

          <div>
            <label className="block text-sm mb-1 text-white">Type</label>
            <select
              className="input w-full"
              value={newSpot.type}
              onChange={(e) =>
                setNewSpot((prev) => ({ ...prev, type: e.target.value }))
              }
            >
              <option value="public">Public</option>
              <option value="permit">Permit</option>
              <option value="private">Private</option>
            </select>
          </div>

          <div>
            <label className="block text-sm mb-1 text-white">Notes</label>
            <textarea
              className="input w-full"
              rows={3}
              placeholder="Any special instructions..."
              value={newSpot.notes || ''}
              onChange={(e) =>
                setNewSpot((prev) => ({ ...prev, notes: e.target.value }))
              }
            />
          </div>

          <p className="text-sm text-muted-foreground">
            Click anywhere on the map to set location:{' '}
            <span className="font-mono ml-1">
              {newSpot.latitude.toFixed(6)}, {newSpot.longitude.toFixed(6)}
            </span>
          </p>

          <div className="flex justify-end space-x-2">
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
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSave}
              disabled={!newSpot.name || !newSpot.latitude}
            >
              Save
            </Button>
          </div>
        </div>
      )}

      {/* ── Nearest Spots List (shown when a searchLocation exists) ── */}
      {searchLocation && (
        <div className="mb-4 bg-card rounded-lg border border-border p-4">
          <h2 className="text-xl font-semibold text-white mb-2">Nearest 5 Spots</h2>
          {nearestSpots.length === 0 ? (
            <p className="text-sm text-muted-foreground">No parking spots nearby.</p>
          ) : (
            <ul className="space-y-2">
              {nearestSpots.map((s) => {
                const distance = getDistanceMeters(searchLocation, {
                  lat: s.latitude,
                  lng: s.longitude,
                });
                const distanceKm = (distance / 1000).toFixed(2);
                return (
                  <li
                    key={s.id}
                    className="flex items-center justify-between bg-surface rounded-md p-3"
                  >
                    <div>
                      <p className="font-medium text-white">{s.name}</p>
                      {s.address && (
                        <p className="text-sm text-muted-foreground">{s.address}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {distanceKm} km away
                      </p>
                    </div>
                    <div className="flex flex-col space-y-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          // 1) Recenters the map on that spot
                          if (mapRef.current) {
                            mapRef.current.setView(
                              [s.latitude, s.longitude],
                              16,
                              { animate: true }
                            );
                          }
                          // 2) Opens that marker's popup
                          const marker = markerRefs.current[s.id];
                          if (marker) {
                            marker.openPopup();
                          }
                        }}
                      >
                        View
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => openGoogleMaps(s)}
                      >
                        Directions
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* ── Map Container ── */}
      <div className="relative z-0 md:flex-1 h-[60vh] md:h-full rounded-lg overflow-hidden border border-border">
        <MapContainer
          center={[51.509865, -0.118092]}
          zoom={11}
          style={{ height: '100%', width: '100%' }}
          whenCreated={(mapInstance) => {
            mapRef.current = mapInstance;
          }}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />

          {/* Existing parking spots */}
          {spots.map((s) => (
            <Marker
              // 1) Attach a ref so we can call openPopup() later:
              ref={(el) => {
                if (el) {
                  markerRefs.current[s.id] = el;
                }
              }}
              key={s.id}
              position={[s.latitude, s.longitude]}
              icon={L.icon({
                iconUrl:
                  'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
                shadowUrl:
                  'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
                iconSize: [25, 41],
                iconAnchor: [12, 41],
              })}
            >
              <Popup>
                <div className="p-2">
                  <p className="font-semibold text-white">{s.name}</p>
                  <p className="text-sm text-muted-foreground capitalize">{s.type}</p>
                  {s.address && (
                    <p className="text-sm text-muted-foreground">{s.address}</p>
                  )}
                  {s.notes && (
                    <p className="text-sm italic mt-2 text-muted-foreground">{s.notes}</p>
                  )}
                  {/* "Delete" and "Directions" removed for operatives */}
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Recenter map if user searched */}
          {searchLocation && <RecenterMap position={searchLocation} />}

          {/* Location selector for adding a new spot */}
          {showAdd && <LocationSelector onClick={onMapClick} />}
        </MapContainer>
      </div>
    </div>
  );
}

export default ParkingOperative;