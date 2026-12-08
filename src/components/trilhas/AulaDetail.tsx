import { useCallback, useState } from "react";
import { ArrowRight, MessageCircle, Send, Trash2, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PandaVideoPlayer, type VideoProgressEvent } from "./PandaVideoPlayer";
import { StarRating } from "./StarRating";
import { QuestionSection } from "./QuestionSection";
import { MaterialsList } from "./MaterialsList";
import {
  useAulaComments,
  useAddAulaComment,
  useDeleteAulaComment,
  useAulaQuestionsCompleted,
  useUpdateAulaVideoProgress,
  useAulaRating,
  useSetAulaRating,
} from "@/hooks/useTrilhas";
import { useAuthContext } from "@/contexts/AuthContext";
import type { TrilhaAula } from "@/hooks/useTrilhas";
import { SkeletonRows } from "@/components/shared/Skeletons";

/** Liga o StarRating (puro) às notas do schema vanguard. */
function VanguardStarRating({ aulaId }: { aulaId: string }) {
  const { data } = useAulaRating(aulaId);
  const setRating = useSetAulaRating();
  return (
    <StarRating
      value={data?.rating ?? 0}
      onChange={(rating) => setRating.mutate({ aulaId, rating })}
      disabled={setRating.isPending}
    />
  );
}

interface AulaDetailProps {
  aula: TrilhaAula;
  isLocked?: boolean;
  onAulaComplete?: () => void;
  onNextAula?: () => void;
  hasNextAula?: boolean;
  referenceMode?: boolean;
}

export function AulaDetail({ aula, isLocked, onAulaComplete, onNextAula, hasNextAula, referenceMode }: AulaDetailProps) {
  const { allAnswered, hasQuestions } = useAulaQuestionsCompleted(aula.id);
  const updateProgress = useUpdateAulaVideoProgress();

  // O player não resolve mais onde gravar (a Academia grava por RPC noutro
  // schema) — quem monta escolhe. Aqui é o upsert direto do Vanguard.
  const handleProgress = useCallback(
    (e: VideoProgressEvent) => {
      updateProgress.mutate({
        aulaId: e.aulaId,
        percent: e.percent,
        reached_50: e.reached50,
        reached_100: e.reached100,
      });
    },
    [updateProgress],
  );

  return (
    <div className="space-y-6">
      <PandaVideoPlayer
        url={aula.panda_video_url}
        title={aula.title}
        locked={isLocked}
        aulaId={aula.id}
        onProgress={handleProgress}
      />

      {aula.description && (
        <p className="text-muted-foreground">{aula.description}</p>
      )}

      {aula.materiais?.length > 0 && <MaterialsList materiais={aula.materiais} />}

      {!referenceMode && <VanguardStarRating aulaId={aula.id} />}

      <QuestionSection aulaId={aula.id} onComplete={onAulaComplete} referenceMode={referenceMode} />

      {!referenceMode && hasNextAula && hasQuestions && allAnswered && (
        <div className="flex justify-center">
          <Button
            onClick={onNextAula}
            className="gap-2 bg-[#93000E] hover:bg-[#93000E]/90"
          >
            Próxima aula
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      )}

      <CommentSection aulaId={aula.id} />
    </div>
  );
}

// ── Comment Section ──────────────────────────────────────────────

function CommentSection({ aulaId }: { aulaId: string }) {
  const { profile } = useAuthContext();
  const { data: comments, isLoading } = useAulaComments(aulaId);
  const addComment = useAddAulaComment();
  const deleteComment = useDeleteAulaComment();
  const [newComment, setNewComment] = useState("");

  const handleSubmit = () => {
    const trimmed = newComment.trim();
    if (!trimmed) return;
    addComment.mutate(
      { aulaId, content: trimmed },
      { onSuccess: () => setNewComment("") }
    );
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-medium flex items-center gap-2">
        <MessageCircle className="w-4 h-4" />
        Comentarios ({comments?.length ?? 0})
      </h3>

      {/* Add comment form */}
      <div className="flex gap-3">
        <div className="w-8 h-8 rounded-full bg-[#93000E]/10 flex items-center justify-center shrink-0">
          <User className="w-4 h-4 text-[#93000E]" />
        </div>
        <div className="flex-1 space-y-2">
          <Textarea
            placeholder="Escreva um comentario..."
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            rows={2}
            className="resize-none focus-visible:ring-[#93000E]"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSubmit();
            }}
          />
          <div className="flex justify-end">
            <Button
              size="sm"
              className="gap-1.5 bg-[#93000E] hover:bg-[#93000E]/90"
              onClick={handleSubmit}
              disabled={!newComment.trim() || addComment.isPending}
            >
              <Send className="w-3.5 h-3.5" />
              Enviar
            </Button>
          </div>
        </div>
      </div>

      {/* Comment list */}
      {isLoading && <SkeletonRows rows={3} rowClassName="h-16" />}

      <div className="space-y-4">
        {comments?.map((comment) => (
          <div key={comment.id} className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center shrink-0">
              {comment.avatar_url ? (
                <img
                  src={comment.avatar_url}
                  alt=""
                  className="w-8 h-8 rounded-full object-cover"
                />
              ) : (
                <User className="w-4 h-4 text-muted-foreground" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">
                  {comment.user_name || "Usuario"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatRelativeTime(comment.created_at)}
                </span>
                {profile?.id === comment.user_id && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="w-6 h-6 text-muted-foreground hover:text-destructive ml-auto"
                    onClick={() =>
                      deleteComment.mutate({ commentId: comment.id, aulaId: comment.aula_id })
                    }
                    disabled={deleteComment.isPending}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
              <p className="text-sm mt-0.5 whitespace-pre-wrap">{comment.content}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatRelativeTime(dateStr: string): string {
  const now = Date.now();
  const date = new Date(dateStr).getTime();
  const diff = now - date;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes}min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return new Date(dateStr).toLocaleDateString("pt-BR");
}
