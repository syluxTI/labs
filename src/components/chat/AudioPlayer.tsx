import { useState, useRef, useEffect } from "react";
import { Play, Pause } from "lucide-react";
import { cn } from "@/lib/utils";

interface AudioPlayerProps {
  src: string;
  isStaff: boolean;
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function AudioPlayer({ src, isStaff }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const setValidDuration = () => {
      if (isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onTime = () => {
      setCurrentTime(audio.currentTime);
      // Some browsers only resolve duration after playback starts
      setValidDuration();
    };
    const onEnded = () => { setIsPlaying(false); setCurrentTime(0); };

    audio.addEventListener("loadedmetadata", setValidDuration);
    audio.addEventListener("durationchange", setValidDuration);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("loadedmetadata", setValidDuration);
      audio.removeEventListener("durationchange", setValidDuration);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", onEnded);
    };
  }, [src]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
    } else {
      audio.play();
    }
    setIsPlaying(!isPlaying);
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = pct * duration;
    setCurrentTime(pct * duration);
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="flex items-center gap-2 mt-1 min-w-[180px]">
      <audio ref={audioRef} src={src} preload="metadata" />
      <button
        type="button"
        onClick={toggle}
        className={cn(
          "shrink-0 h-8 w-8 rounded-full flex items-center justify-center transition-colors",
          isStaff
            ? "bg-primary-foreground/20 hover:bg-primary-foreground/30"
            : "bg-foreground/10 hover:bg-foreground/20"
        )}
      >
        {isPlaying ? (
          <Pause className="h-3.5 w-3.5" />
        ) : (
          <Play className="h-3.5 w-3.5 ml-0.5" />
        )}
      </button>
      <div className="flex-1 min-w-0">
        <div
          className={cn(
            "h-1.5 rounded-full cursor-pointer",
            isStaff ? "bg-primary-foreground/20" : "bg-foreground/10"
          )}
          onClick={seek}
        >
          <div
            className={cn(
              "h-full rounded-full transition-all",
              isStaff ? "bg-primary-foreground/70" : "bg-foreground/50"
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className={cn(
          "text-[10px] mt-0.5",
          isStaff ? "text-primary-foreground/60" : "text-muted-foreground"
        )}>
          {formatTime(currentTime)} / {duration > 0 ? formatTime(duration) : "0:00"}
        </p>
      </div>
    </div>
  );
}
