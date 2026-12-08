import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapContainer, TileLayer, Marker, Circle, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { ArrowLeft, Search, Loader2, Save, MapPin, BookmarkPlus, Trash2, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useToast } from '@/hooks/use-toast';

// Fix default marker icons not loading in Vite bundles.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

interface SavedVenue {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  created_at: string;
}

export default function VenueConfigPage() {
  const navigate = useNavigate();
  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: config, isLoading: configLoading } = useQuery({
    queryKey: ['maestro-event-config'],
    queryFn: async () => {
      const { data, error } = await maestroClient
        .from('event_config')
        .select('*')
        .limit(1)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const { data: savedVenues = [] } = useQuery({
    queryKey: ['maestro-saved-venues'],
    queryFn: async () => {
      const { data, error } = await maestroClient
        .from('saved_venues')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as SavedVenue[];
    },
  });

  // Default starting point: SIG Quadra 2, Brasília-DF (Ed. QD 2 lotes 420/440, lojas 39-44).
  const [venueName, setVenueName] = useState('');
  const [latitude, setLatitude] = useState(-15.7904);
  const [longitude, setLongitude] = useState(-47.9121);
  const [radius, setRadius] = useState(500);

  useEffect(() => {
    if (!config) return;
    setVenueName(config.venue_name ?? '');
    setLatitude(config.latitude);
    setLongitude(config.longitude);
    setRadius(Math.min(1000, Math.max(300, config.radius_meters ?? 500)));
  }, [config]);

  const setAsActive = useMutation({
    mutationFn: async () => {
      const { error } = await maestroClient
        .from('event_config')
        .update({
          venue_name: venueName,
          latitude,
          longitude,
          radius_meters: radius,
          updated_at: new Date().toISOString(),
        })
        .not('id', 'is', null);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maestro-event-config'] });
      toast({ title: 'Local ativo atualizado.' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    },
  });

  const saveToLibrary = useMutation({
    mutationFn: async () => {
      if (!venueName.trim()) throw new Error('Dê um nome ao local antes de salvar.');
      const { error } = await maestroClient.from('saved_venues').insert({
        name: venueName.trim(),
        latitude,
        longitude,
        radius_meters: radius,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maestro-saved-venues'] });
      toast({ title: 'Local adicionado à biblioteca.' });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar na biblioteca',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    },
  });

  const deleteSaved = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await maestroClient.from('saved_venues').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maestro-saved-venues'] });
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Erro ao excluir',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    },
  });

  const loadSaved = (v: SavedVenue) => {
    setVenueName(v.name);
    setLatitude(v.latitude);
    setLongitude(v.longitude);
    setRadius(v.radius_meters);
  };

  const isActiveVenue = (v: SavedVenue) =>
    config != null &&
    Math.abs(config.latitude - v.latitude) < 1e-5 &&
    Math.abs(config.longitude - v.longitude) < 1e-5 &&
    (config.venue_name ?? '') === v.name;

  const hasActiveVenue = !!config && !!(config.venue_name ?? '').trim();

  const formMatchesActive =
    !!config &&
    venueName === (config.venue_name ?? '') &&
    Math.abs(latitude - config.latitude) < 1e-5 &&
    Math.abs(longitude - config.longitude) < 1e-5 &&
    radius === (config.radius_meters ?? 500);

  if (roleLoading || configLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isMaestroAdmin) {
    return <Navigate to="/maestro" replace />;
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/maestro')} className="gap-2">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Button>
      </div>

      <div>
        <h2 className="text-3xl font-bold">Local do evento</h2>
        <p className="text-muted-foreground mt-1">
          Defina o endereço do evento. Os alunos só conseguem fazer check-in se estiverem dentro do raio.
        </p>
      </div>

      {hasActiveVenue ? (
        <div className="flex items-start gap-3 rounded-lg border border-primary/40 bg-primary/5 p-4">
          <div className="mt-0.5 shrink-0 rounded-full bg-primary/15 p-2">
            <MapPin className="w-4 h-4 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                Local ativo
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-foreground">
                Ao vivo
              </span>
            </div>
            <p className="mt-0.5 font-semibold truncate">{config!.venue_name}</p>
            <p className="text-xs text-muted-foreground font-mono">
              {config!.latitude.toFixed(6)}, {config!.longitude.toFixed(6)} · raio{' '}
              {config!.radius_meters} m
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-lg border border-dashed border-border bg-muted/30 p-4">
          <div className="mt-0.5 shrink-0 rounded-full bg-muted p-2">
            <MapPin className="w-4 h-4 text-muted-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Nenhum local ativo
            </span>
            <p className="text-sm text-muted-foreground mt-0.5">
              Os alunos não conseguirão fazer check-in por geolocalização até você definir um local ativo.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6">
        <div className="space-y-3">
          <AddressSearch
            onSelect={(r) => {
              setLatitude(parseFloat(r.lat));
              setLongitude(parseFloat(r.lon));
              if (!venueName) setVenueName(r.display_name.split(',')[0] ?? '');
            }}
          />
          <VenueMap
            latitude={latitude}
            longitude={longitude}
            radius={radius}
            onMarkerChange={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
          />
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <MapPin className="w-3 h-3" />
            Clique no mapa ou arraste o marcador para ajustar. Coordenadas atuais:{' '}
            <code className="font-mono">
              {latitude.toFixed(6)}, {longitude.toFixed(6)}
            </code>
          </p>
        </div>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="venue-name">Nome do local</Label>
            <Input
              id="venue-name"
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              placeholder="Ex: Centro de Convenções Rebouças"
            />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between">
              <Label htmlFor="radius">Raio de aceitação</Label>
              <span className="text-sm text-muted-foreground">{radius} m</span>
            </div>
            <Slider
              id="radius"
              min={300}
              max={1000}
              step={50}
              value={[radius]}
              onValueChange={(v) => setRadius(v[0])}
            />
          </div>

          <div className="space-y-2">
            <Button
              className="w-full gap-2"
              disabled={setAsActive.isPending || formMatchesActive}
              onClick={() => setAsActive.mutate()}
            >
              {setAsActive.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Salvando...
                </>
              ) : formMatchesActive ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Já é o local ativo
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Definir como local ativo
                </>
              )}
            </Button>
            <Button
              variant="outline"
              className="w-full gap-2"
              disabled={saveToLibrary.isPending}
              onClick={() => saveToLibrary.mutate()}
            >
              {saveToLibrary.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <BookmarkPlus className="w-4 h-4" />
              )}
              Salvar na biblioteca
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-3 pt-4 border-t border-border">
        <div>
          <h3 className="text-lg font-semibold">Locais salvos</h3>
          <p className="text-sm text-muted-foreground">
            Clique em um local para carregá-lo no formulário, depois ajuste e defina como ativo.
          </p>
        </div>

        {savedVenues.length === 0 ? (
          <p className="text-sm text-muted-foreground italic py-6 text-center border border-dashed border-border rounded-lg">
            Nenhum local salvo ainda.
          </p>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {savedVenues.map((v) => {
              const active = isActiveVenue(v);
              return (
                <li
                  key={v.id}
                  className={`group flex items-center gap-2 rounded-lg border p-3 transition-colors ${
                    active
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-primary/40 hover:bg-accent/30'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadSaved(v)}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex items-center gap-1.5">
                      {active && <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />}
                      <p className="font-medium truncate">{v.name}</p>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {v.latitude.toFixed(5)}, {v.longitude.toFixed(5)} · raio {v.radius_meters} m
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSaved.mutate(v.id)}
                    disabled={deleteSaved.isPending}
                    className="p-1.5 rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 transition"
                    aria-label={`Excluir ${v.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

// ─── Address search (Nominatim) ─────────────────────────────────────
function AddressSearch({ onSelect }: { onSelect: (r: NominatimResult) => void }) {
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
        // z-[2000] keeps the dropdown above Leaflet controls (z-index 1000).
        <div className="absolute z-[2000] mt-1 w-full max-h-64 overflow-auto rounded-md border border-border bg-popover shadow-lg">
          {results.map((r) => (
            <button
              key={r.place_id}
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

// ─── Leaflet map ────────────────────────────────────────────────────
interface VenueMapProps {
  latitude: number;
  longitude: number;
  radius: number;
  onMarkerChange: (lat: number, lng: number) => void;
}

function VenueMap({ latitude, longitude, radius, onMarkerChange }: VenueMapProps) {
  const markerRef = useRef<L.Marker | null>(null);
  const position = useMemo<[number, number]>(() => [latitude, longitude], [latitude, longitude]);

  return (
    <div className="h-[420px] rounded-lg overflow-hidden border border-border relative isolate">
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
          ref={(ref) => { markerRef.current = ref; }}
          eventHandlers={{
            dragend: () => {
              const m = markerRef.current;
              if (!m) return;
              const { lat, lng } = m.getLatLng();
              onMarkerChange(lat, lng);
            },
          }}
        />
        <Circle center={position} radius={radius} pathOptions={{ color: 'hsl(var(--primary))', fillOpacity: 0.15 }} />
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
    // Only recenter on external changes (search, coord reset) — not on marker drag
    if (Math.abs(lastLat - lat) > 0.0001 || Math.abs(lastLng - lng) > 0.0001) {
      map.setView([lat, lng], map.getZoom());
      lastRef.current = [lat, lng];
    }
  }, [lat, lng, map]);
  return null;
}
