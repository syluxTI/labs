import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, MapPin, Radio, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { useToast } from '@/hooks/use-toast';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import type { MaestroEnrollmentEvent } from '@/integrations/supabase/maestro-types';
import { AddressSearch, VenueMap } from '@/components/maestro/admin/VenuePicker';

/**
 * Map + radius editor for one event's venue. Persists to
 * `maestro.enrollment_events` and can additionally mirror the chosen point
 * to the singleton `event_config` row used by the check-in edge function
 * (the "Ativar check-in aqui" action).
 *
 * Originally inlined in `EventsAdminPage.tsx`; lifted out so the new
 * `EventDetailPage` can reuse it without circular imports.
 */
export function VenueEditor({
  event,
  isCheckInActive,
}: {
  event: MaestroEnrollmentEvent;
  isCheckInActive: boolean;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // Default starting point: SIG Quadra 2, Brasília-DF.
  const [venueName, setVenueName] = useState(event.venue_name ?? '');
  const [latitude, setLatitude] = useState(event.latitude ?? -15.7904);
  const [longitude, setLongitude] = useState(event.longitude ?? -47.9121);
  const [radius, setRadius] = useState(event.radius_meters ?? 500);

  // Sync when the underlying event row changes (e.g. another tab saved).
  useEffect(() => {
    setVenueName(event.venue_name ?? '');
    if (event.latitude != null) setLatitude(event.latitude);
    if (event.longitude != null) setLongitude(event.longitude);
    setRadius(event.radius_meters ?? 500);
  }, [event.id, event.venue_name, event.latitude, event.longitude, event.radius_meters]);

  const dirty =
    venueName !== (event.venue_name ?? '') ||
    Math.abs(latitude - (event.latitude ?? latitude)) > 1e-5 ||
    Math.abs(longitude - (event.longitude ?? longitude)) > 1e-5 ||
    radius !== (event.radius_meters ?? 500) ||
    event.latitude == null;

  const save = useMutation({
    mutationFn: async () => {
      if (!venueName.trim()) throw new Error('Dê um nome ao local antes de salvar.');
      const { error } = await maestroClient
        .from('enrollment_events')
        .update({
          venue_name: venueName.trim(),
          latitude,
          longitude,
          radius_meters: radius,
        })
        .eq('id', event.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maestro-enrollment-events'] });
      queryClient.invalidateQueries({ queryKey: ['maestro-enrollment-event', event.id] });
      toast({ title: 'Local salvo.' });
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar local',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  const activate = useMutation({
    mutationFn: async () => {
      if (!venueName.trim()) throw new Error('Salve o local antes de ativar.');
      // 1. Persist to the event itself.
      const { error: eventErr } = await maestroClient
        .from('enrollment_events')
        .update({
          venue_name: venueName.trim(),
          latitude,
          longitude,
          radius_meters: radius,
        })
        .eq('id', event.id);
      if (eventErr) throw eventErr;

      // 2. Mirror to singleton event_config for the check-in edge function.
      const { error: configErr } = await maestroClient
        .from('event_config')
        .update({
          venue_name: venueName.trim(),
          latitude,
          longitude,
          radius_meters: radius,
          updated_at: new Date().toISOString(),
        })
        .not('id', 'is', null);
      if (configErr) throw configErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maestro-enrollment-events'] });
      queryClient.invalidateQueries({ queryKey: ['maestro-enrollment-event', event.id] });
      queryClient.invalidateQueries({ queryKey: ['maestro-event-config'] });
      toast({ title: 'Check-in ativado neste evento.' });
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao ativar check-in',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  return (
    <div className="p-5 grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5">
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
          height="340px"
        />
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <MapPin className="w-3 h-3" />
          Clique no mapa ou arraste o marcador. Coordenadas:{' '}
          <code className="font-mono">
            {latitude.toFixed(6)}, {longitude.toFixed(6)}
          </code>
        </p>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={`venue-name-${event.id}`}>Nome do local</Label>
          <Input
            id={`venue-name-${event.id}`}
            value={venueName}
            onChange={(e) => setVenueName(e.target.value)}
            placeholder="Ex: Centro de Convenções Rebouças"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between">
            <Label htmlFor={`radius-${event.id}`}>Raio de aceitação</Label>
            <span className="text-sm text-muted-foreground">{radius} m</span>
          </div>
          <Slider
            id={`radius-${event.id}`}
            min={100}
            max={2000}
            step={50}
            value={[radius]}
            onValueChange={(v) => setRadius(v[0])}
          />
        </div>

        <div className="space-y-2">
          <Button
            variant="outline"
            className="w-full gap-2"
            disabled={save.isPending || !dirty}
            onClick={() => save.mutate()}
          >
            {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Salvar local
          </Button>
          <Button
            className="w-full gap-2"
            disabled={activate.isPending || (isCheckInActive && !dirty)}
            onClick={() => activate.mutate()}
          >
            {activate.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Radio className="w-4 h-4" />
            )}
            {isCheckInActive && !dirty ? 'Check-in já ativo' : 'Ativar check-in aqui'}
          </Button>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Ativar aqui faz o check-in por geolocalização e o código de 6 dígitos passarem a usar
            as coordenadas desse local.
          </p>
        </div>
      </div>
    </div>
  );
}
