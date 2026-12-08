import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  ImageIcon,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Building2,
  Package,
  X,
  Upload,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

type ContextStep = "brand_info" | "product";

interface BrandAuditContextProps {
  logoFile: File | null;
  setLogoFile: (f: File | null) => void;
  segment: string;
  setSegment: (v: string) => void;
  mainProduct: string;
  setMainProduct: (v: string) => void;
  onComplete: () => void;
  onBack: () => void;
}

const SEGMENT_SUGGESTIONS = [
  "Tecnologia / SaaS",
  "E-commerce / Varejo",
  "Saúde / Bem-estar",
  "Educação / Cursos",
  "Alimentação / Restaurantes",
  "Moda / Vestuário",
  "Beleza / Cosméticos",
  "Serviços financeiros",
  "Construção / Imobiliário",
  "Consultoria / Serviços profissionais",
  "Indústria / Manufatura",
  "Agronegócio",
];

const MAX_LOGO_SIZE = 5 * 1024 * 1024; // 5MB

export function BrandAuditContext({
  logoFile,
  setLogoFile,
  segment,
  setSegment,
  mainProduct,
  setMainProduct,
  onComplete,
  onBack,
}: BrandAuditContextProps) {
  const [contextStep, setContextStep] = useState<ContextStep>("brand_info");
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canAdvanceFromInfo = segment.trim().length > 0;
  const canAdvanceFromProduct = mainProduct.trim().length > 0;

  // Generate/revoke preview URL
  useEffect(() => {
    if (logoFile) {
      const url = URL.createObjectURL(logoFile);
      setLogoPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setLogoPreview(null);
  }, [logoFile]);

  const handleFileSelect = (file: File) => {
    setLogoError(null);
    if (!file.type.match(/^image\/(png|jpeg|webp)$/)) {
      setLogoError("Formato inválido. Use PNG, JPG ou WebP.");
      return;
    }
    if (file.size > MAX_LOGO_SIZE) {
      setLogoError("Arquivo muito grande. Máximo 5MB.");
      return;
    }
    setLogoFile(file);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
    // Reset input value so selecting same file triggers change
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const goNext = () => {
    if (contextStep === "brand_info") setContextStep("product");
    else if (contextStep === "product") onComplete();
  };

  const goPrev = () => {
    if (contextStep === "brand_info") onBack();
    else if (contextStep === "product") setContextStep("brand_info");
  };

  const stepNumber = contextStep === "brand_info" ? 2 : 3;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Step indicator */}
      <div className="flex items-center justify-center gap-2">
        {[2, 3].map((n) => (
          <div key={n} className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                n < stepNumber
                  ? "bg-primary text-primary-foreground"
                  : n === stepNumber
                    ? "bg-primary text-primary-foreground ring-4 ring-primary/20"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              {n < stepNumber ? <CheckCircle2 className="w-4 h-4" /> : n}
            </div>
            {n < 3 && (
              <div className={`w-12 h-0.5 ${n < stepNumber ? "bg-primary" : "bg-muted"}`} />
            )}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {/* Step 2: Logo + Segment */}
        {contextStep === "brand_info" && (
          <motion.div
            key="brand_info"
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -30 }}
            transition={{ duration: 0.25 }}
            className="space-y-5"
          >
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto">
                <Building2 className="w-6 h-6 text-primary" />
              </div>
              <h2 className="text-xl font-bold">Sobre a Marca</h2>
              <p className="text-sm text-muted-foreground">
                Informe o segmento e envie o logo da marca para contextualizar a análise.
              </p>
            </div>

            {/* Segment */}
            <Card>
              <CardContent className="py-5 space-y-4">
                <Label className="font-semibold">Segmento / Indústria *</Label>
                <Input
                  placeholder="Ex: Comércio de peças automotivas"
                  value={segment}
                  onChange={(e) => setSegment(e.target.value)}
                />
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground font-medium">Sugestões rápidas:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {SEGMENT_SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSegment(s)}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                          segment === s
                            ? "bg-primary text-primary-foreground border-primary"
                            : "bg-muted/50 text-muted-foreground border-transparent hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Logo Upload */}
            <Card>
              <CardContent className="py-5 space-y-3">
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-5 h-5 text-blue-500" />
                  <Label className="font-semibold">Logo da Marca</Label>
                  <span className="text-xs text-muted-foreground">(opcional)</span>
                </div>

                {logoPreview ? (
                  <div className="relative rounded-lg border bg-muted/30 p-4 flex items-center gap-4">
                    <img
                      src={logoPreview}
                      alt="Logo preview"
                      className="w-20 h-20 object-contain rounded-lg bg-white border"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{logoFile?.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {((logoFile?.size ?? 0) / 1024).toFixed(0)} KB
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0"
                      onClick={() => {
                        setLogoFile(null);
                        setLogoError(null);
                      }}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ) : (
                  <div
                    className={`relative rounded-lg border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                      isDragging
                        ? "border-primary bg-primary/5"
                        : "border-muted-foreground/20 hover:border-primary/50 hover:bg-muted/30"
                    }`}
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handleInputChange}
                    />
                    <Upload className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
                    <p className="text-sm text-muted-foreground">
                      Arraste o logo aqui ou <span className="text-primary font-medium">clique para selecionar</span>
                    </p>
                    <p className="text-xs text-muted-foreground/70 mt-1">
                      PNG, JPG ou WebP — máx. 5MB
                    </p>
                  </div>
                )}

                {logoError && (
                  <p className="text-xs text-red-500">{logoError}</p>
                )}

                <p className="text-xs text-muted-foreground">
                  O logo será analisado pela IA para avaliação técnica de tipografia, cores, composição e coerência com o posicionamento.
                </p>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {/* Step 3: Main Product */}
        {contextStep === "product" && (
          <motion.div
            key="product"
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -30 }}
            transition={{ duration: 0.25 }}
            className="space-y-5"
          >
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto">
                <Package className="w-6 h-6 text-primary" />
              </div>
              <h2 className="text-xl font-bold">Produto / Serviço Principal</h2>
              <p className="text-sm text-muted-foreground">
                Descreva o principal produto ou serviço oferecido pela marca.
              </p>
            </div>

            <Card>
              <CardContent className="py-5">
                <Textarea
                  placeholder="Ex: Consultoria estratégica para pequenas empresas em fase de crescimento, focando em processos operacionais e gestão financeira."
                  value={mainProduct}
                  onChange={(e) => setMainProduct(e.target.value)}
                  rows={4}
                  className="resize-none"
                />
                <p className="text-xs text-muted-foreground mt-2">
                  Quanto mais detalhado, melhor será a análise da IA.
                </p>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation */}
      <div className="flex items-center justify-between pt-2">
        <Button variant="ghost" onClick={goPrev} className="gap-2">
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Button>
        <Button
          onClick={goNext}
          disabled={
            (contextStep === "brand_info" && !canAdvanceFromInfo) ||
            (contextStep === "product" && !canAdvanceFromProduct)
          }
          className="gap-2"
        >
          {contextStep === "product" ? "Iniciar Questionário" : "Próximo"}
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
