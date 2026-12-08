import { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, TileLayer, Marker, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { Loader2, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

// Fix default marker icons not loading in Vite bundles.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

export interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export function AddressSearch({ onSelect }: { onSelect: (r: NominatimResult) => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 3) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`,
          { headers: { Accept: 'application/json' } },
        );
        const json: NominatimResult[] = await res.json();
        setResults(json);
        setOpen(true);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 500);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  return (
    <div className="relative">
      <div className="relative">
        {loading ? (
          <Loader2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground animate-spin" />
        ) : (
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        )}
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Buscar endereço (ex: Av. Paulista 1578)"
          className="pl-9"
        />
      </div>
      {open && results.length > 0 && (
        <div className="absolute z-[2000] mt-1 w-full max-h-64 overflow-auto rounded-md border border-border bg-popover shadow-lg">
          {results.map((r) => (
            <button
              key={r.place_id}
              type="button"
              className="w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(r);
                setQuery(r.display_name);
                setOpen(false);
              }}
            >
              {r.display_name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface VenueMapProps {
  latitude: number;
  longitude: number;
  radius: number;
  onMarkerChange: (lat: number, lng: number) => void;
  height?: string;
}

export function VenueMap({ latitude, longitude, radius, onMarkerChange, height = '360px' }: VenueMapProps) {
  const markerRef = useRef<L.Marker | null>(null);
  const position = useMemo<[number, number]>(() => [latitude, longitude], [latitude, longitude]);

  return (
    <div className="rounded-lg overflow-hidden border border-border relative isolate" style={{ height }}>
      <MapContainer
        center={position}
        zoom={15}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterOnChange lat={latitude} lng={longitude} />
        <ClickHandler onClick={onMarkerChange} />
        <Marker
          position={position}
          draggable
          ref={(ref) => {
            markerRef.current = ref;
          }}
          eventHandlers={{
            dragend: () => {
              const m = markerRef.current;
              if (!m) return;
              const { lat, lng } = m.getLatLng();
              onMarkerChange(lat, lng);
            },
          }}
        />
        <Circle
          center={position}
          radius={radius}
          pathOptions={{ color: 'hsl(var(--primary))', fillOpacity: 0.15 }}
        />
      </MapContainer>
    </div>
  );
}

function ClickHandler({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  const map = useMap();
  useEffect(() => {
    const handler = (e: L.LeafletMouseEvent) => onClick(e.latlng.lat, e.latlng.lng);
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [map, onClick]);
  return null;
}

function RecenterOnChange({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  const lastRef = useRef<[number, number]>([lat, lng]);
  useEffect(() => {
    const [lastLat, lastLng] = lastRef.current;
    if (Math.abs(lastLat - lat) > 0.0001 || Math.abs(lastLng - lng) > 0.0001) {
      map.setView([lat, lng], map.getZoom());
      lastRef.current = [lat, lng];
    }
  }, [lat, lng, map]);
  return null;
}
