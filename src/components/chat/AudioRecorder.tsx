import { useState, useRef, useEffect, useCallback } from "react";
import { Mic, Square, Play, Pause, Trash2, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type Status = "idle" | "recording" | "preview";

interface AudioRecorderProps {
  onRecordingComplete: (file: File) => void;
  onStatusChange?: (active: boolean) => void;
  disabled?: boolean;
  compact?: boolean;
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const MAX_DURATION = 300; // 5 minutes

export function AudioRecorder({ onRecordingComplete, onStatusChange, disabled, compact }: AudioRecorderProps) {
  const [status, setStatus] = useState<Status>("idle");
  const [seconds, setSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach(t => t.stop());
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Recording timer
  useEffect(() => {
    if (status === "recording") {
      setSeconds(0);
      timerRef.current = setInterval(() => {
        setSeconds(prev => {
          if (prev >= MAX_DURATION - 1) {
            stopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [status]);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";

      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        setAudioBlob(blob);
        setAudioUrl(url);
        setStatus("preview");
        stream.getTracks().forEach(t => t.stop());
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setStatus("recording");
      onStatusChange?.(true);
    } catch {
      toast.error("Permita o acesso ao microfone para gravar audio.", { duration: 3000 });
      setStatus("idle");
      onStatusChange?.(false);
      streamRef.current?.getTracks().forEach(t => t.stop());
    }
  };

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const discard = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setAudioUrl(null);
    setIsPlaying(false);
    setSeconds(0);
    setStatus("idle");
    onStatusChange?.(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  };

  const send = () => {
    if (!audioBlob) return;
    const ext = audioBlob.type.includes("webm") ? "webm" : "mp4";
    const file = new File([audioBlob], `audio-${Date.now()}.${ext}`, { type: audioBlob.type });
    onRecordingComplete(file);
    // Reset without revoking — the parent now owns the file
    setAudioBlob(null);
    setAudioUrl(null);
    setIsPlaying(false);
    setSeconds(0);
    setStatus("idle");
    onStatusChange?.(false);
  };

  const togglePreviewPlay = () => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;
    if (isPlaying) {
      audio.pause();
    } else {
      audio.play();
    }
    setIsPlaying(!isPlaying);
  };

  // Idle: just the mic button
  if (status === "idle") {
    return (
      <button
        type="button"
        className={cn(
          "inline-flex items-center justify-center shrink-0 rounded-md cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors",
          compact ? "h-10 w-10 rounded-full" : "h-10 w-10"
        )}
        title="Gravar audio"
        onClick={startRecording}
        disabled={disabled}
      >
        <Mic className="h-4 w-4" />
      </button>
    );
  }

  // Recording: red dot + timer + stop button
  if (status === "recording") {
    return (
      <div className="flex items-center gap-3 flex-1 px-2">
        <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
        <span className="text-sm font-mono text-red-500 tabular-nums">
          {formatTime(seconds)}
        </span>
        <div className="flex-1" />
        <button
          type="button"
          onClick={stopRecording}
          className="h-8 w-8 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
          title="Parar gravacao"
        >
          <Square className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  // Preview: play/pause + send + discard
  return (
    <div className="flex items-center gap-2 flex-1 px-2">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onEnded={() => setIsPlaying(false)}
        />
      )}
      <button
        type="button"
        onClick={togglePreviewPlay}
        className="h-8 w-8 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 transition-colors"
      >
        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
      </button>
      <span className="text-xs font-mono text-muted-foreground tabular-nums">
        {formatTime(seconds)}
      </span>
      <div className="flex-1" />
      <button
        type="button"
        onClick={discard}
        className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10 flex items-center justify-center transition-colors"
        title="Descartar"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={send}
        disabled={disabled}
        className="h-8 w-8 shrink-0 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors"
        title="Enviar audio"
      >
        <Send className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
