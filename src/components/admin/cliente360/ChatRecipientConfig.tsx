import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MessageCircle, Check, User } from "lucide-react";
import { useChatRecipient, useUpdateChatRecipient } from "@/hooks/useChatMessages";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { CompanyTeamMember } from "@/hooks/useCompanyDetails";

interface ChatRecipientConfigProps {
  companyId: string;
  team: CompanyTeamMember[];
}

export function ChatRecipientConfig({ companyId, team }: ChatRecipientConfigProps) {
  const { data: currentRecipient, isLoading: recipientLoading } = useChatRecipient(companyId);
  const updateRecipient = useUpdateChatRecipient();
  const [selectedUserId, setSelectedUserId] = useState<string>("");

  // Get all internal staff that could be chat recipients
  const { data: staffMembers } = useQuery({
    queryKey: ['staff-for-chat'],
    queryFn: async () => {
      // Get all profiles that are internal staff
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url')
        .eq('is_active', true);
      
      if (error) throw error;
      
      // Filter to only staff roles. v2 has no 'director' enum value — legacy
      // directors collapsed to 'admin' in Phase 2 — so the filter drops it.
      // Admin caller is staff, covered by "user_roles_v2: staff manage".
      const { data: roles } = await supabase
        .schema('shared')
        .from('user_roles_v2')
        .select('user_id, role')
        .in('role', ['consultant', 'cs', 'admin']);
      
      const staffUserIds = new Set(roles?.map(r => r.user_id) || []);
      
      return profiles?.filter(p => staffUserIds.has(p.id)) || [];
    },
  });

  const handleSave = async () => {
    if (!selectedUserId) return;
    
    try {
      await updateRecipient.mutateAsync({ 
        companyId, 
        userId: selectedUserId === 'none' ? null : selectedUserId 
      });
      toast.success('Destinatário do chat atualizado');
    } catch (error) {
      toast.error('Erro ao atualizar destinatário');
    }
  };

  // Combine team members with all staff
  const allOptions = [
    ...(team || []).map(m => ({
      id: m.user_id,
      name: m.profile?.full_name || m.profile?.email || 'Membro',
      email: m.profile?.email || '',
      avatar: m.profile?.avatar_url,
      role: m.role,
      isTeamMember: true,
    })),
    ...(staffMembers || [])
      .filter(s => !team?.some(t => t.user_id === s.id))
      .map(s => ({
        id: s.id,
        name: s.full_name || s.email,
        email: s.email,
        avatar: s.avatar_url,
        role: null,
        isTeamMember: false,
      })),
  ];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-medium flex items-center gap-2">
          <MessageCircle className="w-4 h-4" />
          Configurar Destinatário do Chat
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Selecione quem irá receber as mensagens do chat quando o cliente enviar mensagens.
        </p>

        {currentRecipient && (
          <div className="flex items-center gap-3 p-3 bg-secondary/50 rounded-lg">
            <Avatar className="h-8 w-8">
              <AvatarImage src={currentRecipient.avatar_url || undefined} />
              <AvatarFallback>
                {currentRecipient.full_name?.slice(0, 2).toUpperCase() || <User className="w-4 h-4" />}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <p className="text-sm font-medium">{currentRecipient.full_name}</p>
              <p className="text-xs text-muted-foreground">{currentRecipient.email}</p>
            </div>
            <Badge variant="outline" className="text-xs">
              <Check className="w-3 h-3 mr-1" />
              Atual
            </Badge>
          </div>
        )}

        <div className="flex gap-2">
          <Select 
            value={selectedUserId} 
            onValueChange={setSelectedUserId}
          >
            <SelectTrigger className="flex-1">
              <SelectValue placeholder="Selecionar destinatário..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">
                <span className="text-muted-foreground">Nenhum (desativar)</span>
              </SelectItem>
              {allOptions.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  <div className="flex items-center gap-2">
                    <span>{option.name}</span>
                    {option.isTeamMember && (
                      <Badge variant="secondary" className="text-[10px] py-0">
                        Equipe
                      </Badge>
                    )}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button 
            onClick={handleSave}
            disabled={!selectedUserId || updateRecipient.isPending}
          >
            Salvar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
