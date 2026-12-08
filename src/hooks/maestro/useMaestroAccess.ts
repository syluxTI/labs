import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMaestroRole } from "./useMaestroRole";

export function useMaestroAccess() {
  const { user } = useAuth();
  const { isMaestroAdmin } = useMaestroRole();
  const queryClient = useQueryClient();

  const { data: unlockedDays, isLoading } = useQuery({
    queryKey: ["maestro-unlocked-days", user?.id],
    queryFn: async (): Promise<number[]> => {
      if (!user) return [];
      const { data, error } = await maestroClient.rpc("unlocked_days");
      if (error) throw error;
      return (data as number[]) ?? [];
    },
    enabled: !!user,
  });

  const isDayUnlocked = (dayNum: number) =>
    isMaestroAdmin || (unlockedDays ?? []).includes(dayNum);

  const checkinMutation = useMutation({
    mutationFn: async (payload: {
      method: "geolocation" | "access_code";
      day_number: number;
      latitude?: number;
      longitude?: number;
      code?: string;
    }) => {
      const { data, error } = await supabase.functions.invoke("maestro-checkin", {
        body: payload,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as { success: boolean; unlocked_days: number[] };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maestro-unlocked-days"] });
    },
  });

  const checkinWithGeo = async (dayNumber: number) => {
    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 15_000,
        maximumAge: 0,
      });
    });

    return checkinMutation.mutateAsync({
      method: "geolocation",
      day_number: dayNumber,
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    });
  };

  const checkinWithCode = async (dayNumber: number, code: string) => {
    return checkinMutation.mutateAsync({
      method: "access_code",
      day_number: dayNumber,
      code,
    });
  };

  return {
    unlockedDays: unlockedDays ?? [],
    isDayUnlocked,
    isLoading,
    checkinWithGeo,
    checkinWithCode,
    isCheckinLoading: checkinMutation.isPending,
  };
}
