import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useUpsertPersona } from "@/hooks/turing/useTuringAdmin";
import type { TuringPersona } from "@/hooks/turing/types";

interface StaffOption {
  id: string;
  label: string;
}

interface TuringPersonaCardProps {
  eventId: string;
  persona: TuringPersona | null;
  staffOptions: StaffOption[];
  onSaved: () => void;
}

export function TuringPersonaCard({
  eventId,
  persona,
  staffOptions,
  onSaved,
}: TuringPersonaCardProps) {
  const [displayName, setDisplayName] = useState(persona?.display_name ?? "");
  const [avatarUrl, setAvatarUrl] = useState(persona?.avatar_url ?? "");
  const [systemPrompt, setSystemPrompt] = useState(persona?.system_prompt ?? "");
  const [humanUserId, setHumanUserId] = useState<string | null>(
    persona?.human_user_id ?? null,
  );
  const [humanCapacity, setHumanCapacity] = useState(persona?.human_capacity ?? 3);
  const [voiceId, setVoiceId] = useState(persona?.elevenlabs_voice_id ?? "");

  const upsert = useUpsertPersona();

  const handleSave = async () => {
    if (!displayName.trim() || !systemPrompt.trim()) {
      toast.error("Nome e system prompt são obrigatórios");
      return;
    }
    try {
      await upsert.mutateAsync({
        id: persona?.id,
        event_id: eventId,
        display_name: displayName.trim(),
        avatar_url: avatarUrl.trim() || null,
        system_prompt: systemPrompt.trim(),
        human_user_id: humanUserId,
        human_capacity: humanCapacity,
        elevenlabs_voice_id: voiceId.trim() || null,
      });
      toast.success("Persona salva");
      onSaved();
    } catch (err) {
      toast.error(`Erro ao salvar: ${String(err)}`);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {persona ? persona.display_name : "Nova persona"}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <Label>Nome exibido</Label>
          <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        <div>
          <Label>URL do avatar</Label>
          <Input
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://…"
          />
        </div>
        <div>
          <Label>System prompt (Português)</Label>
          <Textarea
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={6}
            placeholder="Você é Ana, consultora sênior da BRL Vanguard…"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Consultor humano</Label>
            <Select
              value={humanUserId ?? "none"}
              onValueChange={(v) => setHumanUserId(v === "none" ? null : v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Nenhum" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nenhum (só IA)</SelectItem>
                {staffOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Capacidade humana</Label>
            <Input
              type="number"
              min={0}
              value={humanCapacity}
              onChange={(e) => setHumanCapacity(Number(e.target.value) || 0)}
            />
          </div>
        </div>
        <div>
          <Label>Voice ID ElevenLabs</Label>
          <Input
            value={voiceId}
            onChange={(e) => setVoiceId(e.target.value)}
            placeholder="voice_xxx"
          />
        </div>
        <div className="flex justify-end">
          <Button onClick={handleSave} disabled={upsert.isPending}>
            {upsert.isPending ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
