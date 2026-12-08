import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { 
  FileText, 
  Plus, 
  Pin, 
  Phone,
  Video,
  AlertCircle,
  Clock
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { CompanyNote } from "@/hooks/useCompanyDetails";

interface ClienteNotasProps {
  notes: CompanyNote[];
  onAddNote: (content: string, noteType: string) => void;
}

const NOTE_TYPE_ICONS: Record<string, React.ElementType> = {
  general: FileText,
  meeting: Video,
  call: Phone,
  important: AlertCircle,
  followup: Clock,
};

const NOTE_TYPE_LABELS: Record<string, string> = {
  general: "Geral",
  meeting: "Reunião",
  call: "Ligação",
  important: "Importante",
  followup: "Follow-up",
};

const NOTE_TYPE_COLORS: Record<string, string> = {
  general: "bg-muted text-muted-foreground",
  meeting: "bg-purple-500/20 text-purple-500",
  call: "bg-[#686868]/20 text-muted-foreground",
  important: "bg-red-500/20 text-red-500",
  followup: "bg-[#686868]/20 text-muted-foreground",
};

export function ClienteNotas({ notes, onAddNote }: ClienteNotasProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [newNoteContent, setNewNoteContent] = useState("");
  const [noteType, setNoteType] = useState<string>("general");

  const handleAddNote = () => {
    if (newNoteContent.trim()) {
      onAddNote(newNoteContent.trim(), noteType);
      setNewNoteContent("");
      setNoteType("general");
      setIsAdding(false);
    }
  };

  const pinnedNotes = notes.filter(n => n.is_pinned);
  const regularNotes = notes.filter(n => !n.is_pinned);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <FileText className="w-4 h-4" />
            Notas
          </CardTitle>
          <Button 
            variant="ghost" 
            size="sm" 
            className="h-7 text-xs gap-1"
            onClick={() => setIsAdding(!isAdding)}
          >
            <Plus className="w-3 h-3" />
            Nova
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Add note form */}
        {isAdding && (
          <div className="space-y-3 p-3 bg-muted/30 rounded-lg border">
            <div className="flex gap-2">
              {Object.entries(NOTE_TYPE_LABELS).map(([key, label]) => (
                <Button
                  key={key}
                  variant={noteType === key ? "secondary" : "ghost"}
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setNoteType(key)}
                >
                  {label}
                </Button>
              ))}
            </div>
            <Textarea
              placeholder="Escreva sua nota..."
              value={newNoteContent}
              onChange={(e) => setNewNoteContent(e.target.value)}
              rows={3}
              className="resize-none"
            />
            <div className="flex justify-end gap-2">
              <Button 
                variant="ghost" 
                size="sm"
                onClick={() => {
                  setIsAdding(false);
                  setNewNoteContent("");
                }}
              >
                Cancelar
              </Button>
              <Button 
                size="sm"
                onClick={handleAddNote}
                disabled={!newNoteContent.trim()}
              >
                Salvar Nota
              </Button>
            </div>
          </div>
        )}

        {/* Pinned notes */}
        {pinnedNotes.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Pin className="w-3 h-3" />
              Fixadas
            </p>
            {pinnedNotes.map((note) => (
              <NoteCard key={note.id} note={note} />
            ))}
          </div>
        )}

        {/* Regular notes */}
        {regularNotes.length > 0 && (
          <div className="space-y-2">
            {pinnedNotes.length > 0 && (
              <p className="text-xs text-muted-foreground">Recentes</p>
            )}
            {regularNotes.map((note) => (
              <NoteCard key={note.id} note={note} />
            ))}
          </div>
        )}

        {notes.length === 0 && !isAdding && (
          <div className="text-center py-6 text-muted-foreground">
            <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Nenhuma nota registrada</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function NoteCard({ note }: { note: CompanyNote }) {
  const Icon = NOTE_TYPE_ICONS[note.note_type] || FileText;
  const colorClass = NOTE_TYPE_COLORS[note.note_type] || NOTE_TYPE_COLORS.general;

  return (
    <div className={cn(
      "p-3 rounded-lg border",
      note.is_pinned ? "bg-[#93000E]/5 border-[#93000E]/20" : "bg-card"
    )}>
      <div className="flex items-start gap-3">
        <div className={cn(
          "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
          colorClass
        )}>
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="outline" className="text-[10px]">
              {NOTE_TYPE_LABELS[note.note_type]}
            </Badge>
            <span className="text-[10px] text-muted-foreground">
              {format(new Date(note.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
            </span>
            {note.is_pinned && <Pin className="w-3 h-3 text-[#93000E]" />}
          </div>
          <p className="text-sm whitespace-pre-wrap">{note.content}</p>
        </div>
      </div>
    </div>
  );
}
