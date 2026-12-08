import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useClient } from "@/contexts/ClientContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { 
  ArrowLeft, 
  ArrowRight, 
  Clock,
  Check
} from "lucide-react";
import { format, addDays } from "date-fns";
import { ptBR } from "date-fns/locale";

const timeSlots = [
  "09:00",
  "10:00",
  "11:00",
  "14:00",
  "15:00",
  "16:00",
];

const OnboardingAgendar = () => {
  const navigate = useNavigate();
  const { setScheduledDate, setOnboardingStatus } = useClient();
  const [selectedDate, setSelectedDate] = useState<Date | undefined>();
  const [selectedTime, setSelectedTime] = useState<string | null>(null);

  const handleConfirm = () => {
    if (selectedDate && selectedTime) {
      const formattedDate = format(selectedDate, "dd/MM/yyyy", { locale: ptBR });
      setScheduledDate(`${formattedDate} às ${selectedTime}`);
      setOnboardingStatus("scheduled");
      navigate("/vanguard/onboarding");
    }
  };

  const disabledDays = {
    before: addDays(new Date(), 15),
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate("/vanguard/onboarding")} className="h-8 w-8">
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div>
          <h1 className="text-lg font-semibold">Agendar Call de Onboarding</h1>
          <p className="text-sm text-muted-foreground">Escolha a data e horário</p>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {/* Calendar */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Selecione uma data</CardTitle>
          </CardHeader>
          <CardContent>
            <Calendar
              mode="single"
              selected={selectedDate}
              onSelect={setSelectedDate}
              disabled={disabledDays}
              locale={ptBR}
              className="rounded-md border pointer-events-auto"
            />
          </CardContent>
        </Card>

        {/* Time Slots */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Horários Disponíveis</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedDate ? (
              <div className="grid grid-cols-2 gap-2">
                {timeSlots.map((time) => (
                  <Button
                    key={time}
                    variant={selectedTime === time ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedTime(time)}
                  >
                    <Clock className="w-3 h-3 mr-2" />
                    {time}
                  </Button>
                ))}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <Clock className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-xs">Selecione uma data</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Summary & Confirm */}
      {selectedDate && selectedTime && (
        <Card className="border-primary/20">
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-status-completed/20 flex items-center justify-center">
                  <Check className="w-4 h-4 text-status-completed" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Sua call será agendada para:</p>
                  <p className="text-sm font-medium text-primary">
                    {format(selectedDate, "EEEE, dd 'de' MMMM", { locale: ptBR })} às {selectedTime}
                  </p>
                </div>
              </div>
              <Button onClick={handleConfirm} size="sm">
                Confirmar
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default OnboardingAgendar;
