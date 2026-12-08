import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ClipboardList, Pencil, Plus, FileText, Trash2 } from "lucide-react";
import { toast } from "sonner";

const inputTypeOptions = [
  { value: "likert", label: "Escala Likert (1-5)" },
  { value: "text", label: "Texto livre" },
  { value: "number", label: "Número" },
  { value: "currency", label: "Valor monetário" },
  { value: "percentage", label: "Percentual" },
  { value: "yes_no", label: "Sim/Não" },
  { value: "yes_no_explain", label: "Sim/Não com explicação" },
  { value: "multi_choice", label: "Múltipla escolha" },
  { value: "list", label: "Lista de itens" },
  { value: "funnel_stages", label: "Etapas de Funil" },
  { value: "journey_stages", label: "Etapas da Jornada" },
  { value: "tools_by_area", label: "Ferramentas por Área" },
  { value: "area_mapping", label: "Mapeamento por Área" },
];

export default function AdminDiagnosticos() {
  const [editingQuestion, setEditingQuestion] = useState<any>(null);
  const [questionForm, setQuestionForm] = useState({
    text: "",
    description: "",
    input_type: "likert",
    is_required: true,
    weight: 1,
  });
  const queryClient = useQueryClient();

  // Fetch blocks with questions
  const { data: blocks, isLoading } = useQuery({
    queryKey: ["admin-blocks"],
    queryFn: async () => {
      const { data: blocksData, error: blocksError } = await supabase
        .schema('vanguard')
        .from("diagnostic_blocks")
        .select("*")
        .order("order_index");
      
      if (blocksError) throw blocksError;

      // Fetch questions for each block
      const blocksWithQuestions = await Promise.all(
        blocksData.map(async (block) => {
          const { data: questions } = await supabase
            .schema('vanguard')
            .from("diagnostic_questions")
            .select("*")
            .eq("block_id", block.id)
            .eq("is_active", true)
            .order("order_index");
          return { ...block, questions: questions || [] };
        })
      );

      return blocksWithQuestions;
    },
  });

  // Update question mutation
  const updateQuestionMutation = useMutation({
    mutationFn: async (data: any) => {
      const { error } = await supabase
        .schema('vanguard')
        .from("diagnostic_questions")
        .update({
          text: data.text,
          description: data.description,
          input_type: data.input_type,
          is_required: data.is_required,
          weight: data.weight,
        })
        .eq("id", data.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-blocks"] });
      toast.success("Pergunta atualizada!");
      handleCloseDialog();
    },
    onError: (error) => {
      toast.error("Erro: " + error.message);
    },
  });

  // Toggle question active status
  const toggleQuestionMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const { error } = await supabase
        .schema('vanguard')
        .from("diagnostic_questions")
        .update({ is_active: isActive })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-blocks"] });
    },
  });

  const handleOpenEdit = (question: any) => {
    setEditingQuestion(question);
    setQuestionForm({
      text: question.text,
      description: question.description || "",
      input_type: question.input_type,
      is_required: question.is_required,
      weight: question.weight || 1,
    });
  };

  const handleCloseDialog = () => {
    setEditingQuestion(null);
    setQuestionForm({
      text: "",
      description: "",
      input_type: "likert",
      is_required: true,
      weight: 1,
    });
  };

  const handleSave = () => {
    if (!questionForm.text.trim()) {
      toast.error("Texto da pergunta é obrigatório");
      return;
    }
    updateQuestionMutation.mutate({
      id: editingQuestion.id,
      ...questionForm,
    });
  };

  // Count total questions
  const totalQuestions = blocks?.reduce((sum, b) => sum + b.questions.length, 0) || 0;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Questionários</h1>
          <p className="text-muted-foreground">
            Gerencie blocos e perguntas do insight 360°
          </p>
        </div>
        <Badge variant="secondary" className="text-sm">
          {totalQuestions} perguntas ativas
        </Badge>
      </div>

      {/* Blocks Accordion */}
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : blocks?.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <ClipboardList className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="font-medium mb-1">Nenhum bloco encontrado</h3>
            <p className="text-sm text-muted-foreground">
              Configure os blocos do insight 360° no banco de dados
            </p>
          </CardContent>
        </Card>
      ) : (
        <Accordion type="multiple" className="space-y-2">
          {blocks?.map((block) => (
            <AccordionItem
              key={block.id}
              value={block.id}
              className="border rounded-lg px-4 bg-card"
            >
              <AccordionTrigger className="hover:no-underline">
                <div className="flex items-center gap-4 text-left">
                  <div className="w-10 h-10 rounded-lg bg-[#93000E]/10 flex items-center justify-center">
                    <FileText className="w-5 h-5 text-[#93000E]" />
                  </div>
                  <div>
                    <h3 className="font-semibold">{block.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {block.slug} • {block.questions.length} perguntas
                    </p>
                  </div>
                </div>
              </AccordionTrigger>
              <AccordionContent className="pt-4 pb-6">
                <div className="space-y-2">
                  {block.questions.map((question: any, index: number) => (
                    <div
                      key={question.id}
                      className="flex items-start gap-4 p-4 rounded-lg bg-muted/50 hover:bg-muted/80 transition-colors"
                    >
                      <span className="text-sm font-medium text-muted-foreground w-8">
                        {index + 1}.
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium line-clamp-2">
                          {question.text}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant="outline" className="text-xs">
                            {inputTypeOptions.find((o) => o.value === question.input_type)?.label ||
                              question.input_type}
                          </Badge>
                          {question.is_required && (
                            <Badge variant="secondary" className="text-xs">
                              Obrigatória
                            </Badge>
                          )}
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleOpenEdit(question)}
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                  {block.questions.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Nenhuma pergunta neste bloco
                    </p>
                  )}
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}

      {/* Edit Question Dialog */}
      <Dialog open={!!editingQuestion} onOpenChange={() => handleCloseDialog()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Editar Pergunta</DialogTitle>
            <DialogDescription>
              Modifique os campos da pergunta
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label>Texto da Pergunta *</Label>
              <Textarea
                value={questionForm.text}
                onChange={(e) => setQuestionForm({ ...questionForm, text: e.target.value })}
                placeholder="Digite a pergunta..."
                rows={3}
              />
            </div>

            <div className="grid gap-2">
              <Label>Descrição / Ajuda</Label>
              <Textarea
                value={questionForm.description}
                onChange={(e) => setQuestionForm({ ...questionForm, description: e.target.value })}
                placeholder="Texto de apoio opcional..."
                rows={2}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Tipo de Input</Label>
                <Select
                  value={questionForm.input_type}
                  onValueChange={(v) => setQuestionForm({ ...questionForm, input_type: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {inputTypeOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-2">
                <Label>Peso</Label>
                <Input
                  type="number"
                  min={0}
                  step={0.1}
                  value={questionForm.weight}
                  onChange={(e) => setQuestionForm({ ...questionForm, weight: parseFloat(e.target.value) || 1 })}
                />
              </div>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
              <Label htmlFor="required" className="cursor-pointer">
                Pergunta obrigatória
              </Label>
              <Switch
                id="required"
                checked={questionForm.is_required}
                onCheckedChange={(v) => setQuestionForm({ ...questionForm, is_required: v })}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={updateQuestionMutation.isPending}>
              {updateQuestionMutation.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
