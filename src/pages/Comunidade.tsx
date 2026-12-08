import { useState } from "react";
import { useClient } from "@/contexts/ClientContext";
import { Navigate } from "react-router-dom";
import { ModuloLockScreen } from "@/components/shared/ModuloLockScreen";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Users, 
  MessageCircle, 
  Send, 
  Calendar,
  MapPin,
  Building2,
  Crown,
  Heart,
  MessageSquare,
  Share2,
  MoreHorizontal,
  Hash,
  TrendingUp,
  Lightbulb,
  Target,
  Briefcase,
  Image,
  Smile,
  BookOpen,
  Award,
  Plus,
  Search,
  Bell
} from "lucide-react";

// Mock data - Espaços/Grupos temáticos
const espacos = [
  { id: "geral", nome: "Geral", icon: Hash, membros: 248, cor: "bg-primary" },
  { id: "vendas", nome: "Vendas & Comercial", icon: TrendingUp, membros: 89, cor: "bg-emerald-500" },
  { id: "gestao", nome: "Gestão de Pessoas", icon: Users, membros: 134, cor: "bg-blue-500" },
  { id: "estrategia", nome: "Estratégia", icon: Target, membros: 67, cor: "bg-violet-500" },
  { id: "financeiro", nome: "Financeiro", icon: Briefcase, membros: 92, cor: "bg-amber-500" },
  { id: "marketing", nome: "Marketing", icon: Lightbulb, membros: 78, cor: "bg-pink-500" },
];

// Mock data - Posts do feed
const postsMock = [
  {
    id: 1,
    autor: { nome: "Carlos Mendes", empresa: "TechSolutions", avatar: "CM" },
    espaco: "Vendas & Comercial",
    conteudo: "Pessoal, alguém tem experiência com CRM para indústria? Estou entre Pipedrive e HubSpot. O que recomendam?",
    tempo: "há 2 horas",
    likes: 12,
    comentarios: 8,
    liked: false,
  },
  {
    id: 2,
    autor: { nome: "Ana Beatriz", empresa: "Studio Design", avatar: "AB" },
    espaco: "Gestão de Pessoas",
    conteudo: "Compartilhando nosso modelo de KRs que funcionou muito bem esse trimestre! Conseguimos 85% de atingimento. 🎯\n\nO segredo foi manter poucos objetivos (máximo 3) e revisar semanalmente. Quem quiser o template, comenta aqui!",
    tempo: "há 5 horas",
    likes: 34,
    comentarios: 22,
    liked: true,
  },
  {
    id: 3,
    autor: { nome: "Dr. Ricardo", empresa: "Consultor", avatar: "DR", isConsultor: true },
    espaco: "Estratégia",
    conteudo: "📚 DICA DA SEMANA: Antes de definir sua estratégia para 2025, faça o exercício de 'pre-mortem'. Imagine que é dezembro de 2025 e seu plano falhou. O que deu errado?\n\nIsso ajuda a identificar riscos que você não considerou no planejamento.",
    tempo: "há 1 dia",
    likes: 89,
    comentarios: 15,
    liked: true,
    destaque: true,
  },
  {
    id: 4,
    autor: { nome: "Juliana Costa", empresa: "JC Advocacia", avatar: "JC" },
    espaco: "Geral",
    conteudo: "Ontem fechamos nossa maior conta do ano! 🎉 Gratidão a todos que compartilharam dicas de negociação aqui na comunidade. Vocês são incríveis!",
    tempo: "há 1 dia",
    likes: 67,
    comentarios: 31,
    liked: false,
  },
];

// Mock data - Membros em destaque
const membrosDestaque = [
  { nome: "Carlos Mendes", empresa: "TechSolutions", avatar: "CM", contribuicoes: 45 },
  { nome: "Ana Beatriz", empresa: "Studio Design", avatar: "AB", contribuicoes: 38 },
  { nome: "Pedro Santos", empresa: "PS Logística", avatar: "PS", contribuicoes: 32 },
];

// Mock data - Próximos eventos
const eventos = [
  { id: 1, titulo: "Monitoria: Gestão de Tempo", data: "Quinta, 14h", participantes: 24 },
  { id: 2, titulo: "Conselho Bimestral SP", data: "15/02, 09h", participantes: 11 },
];

const Comunidade = () => {
  const { state } = useClient();
  const [espacoAtivo, setEspacoAtivo] = useState("geral");
  const [novoPost, setNovoPost] = useState("");
  const [posts, setPosts] = useState(postsMock);

  const diagnosticoCompleto = Object.values(state.diagnosticoProgress).every(p => p === 100);
  if (!diagnosticoCompleto) {
    return <ModuloLockScreen />;
  }

  const handleLike = (postId: number) => {
    setPosts(posts.map(post => {
      if (post.id === postId) {
        return {
          ...post,
          liked: !post.liked,
          likes: post.liked ? post.likes - 1 : post.likes + 1
        };
      }
      return post;
    }));
  };

  const handlePostar = () => {
    if (!novoPost.trim()) return;
    
    const novo = {
      id: posts.length + 1,
      autor: { nome: "João Silva", empresa: "Sua Empresa", avatar: "JS" },
      espaco: espacos.find(e => e.id === espacoAtivo)?.nome || "Geral",
      conteudo: novoPost,
      tempo: "agora",
      likes: 0,
      comentarios: 0,
      liked: false,
    };
    
    setPosts([novo, ...posts]);
    setNovoPost("");
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Comunidade</h1>
          <p className="text-muted-foreground mt-1">
            Conecte-se, aprenda e cresça junto com outros empresários.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" className="gap-2">
            <Search className="w-4 h-4" />
            Buscar
          </Button>
          <Button variant="outline" size="icon" className="relative">
            <Bell className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary text-[10px] font-bold flex items-center justify-center text-primary-foreground">
              3
            </span>
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-4 gap-6">
        {/* Sidebar - Espaços */}
        <div className="space-y-4">
          {/* Espaços */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-medium">Espaços</CardTitle>
                <Button variant="ghost" size="icon" className="h-7 w-7">
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-1">
              {espacos.map((espaco) => {
                const Icon = espaco.icon;
                const isActive = espacoAtivo === espaco.id;
                return (
                  <button
                    key={espaco.id}
                    onClick={() => setEspacoAtivo(espaco.id)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-lg transition-colors text-left ${
                      isActive 
                        ? "bg-primary/10 text-foreground" 
                        : "hover:bg-secondary text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg ${espaco.cor} flex items-center justify-center`}>
                      <Icon className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{espaco.nome}</p>
                      <p className="text-xs text-muted-foreground">{espaco.membros} membros</p>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Eventos */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary" />
                Próximos Eventos
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {eventos.map((evento) => (
                <div key={evento.id} className="p-3 rounded-lg bg-secondary/50">
                  <p className="text-sm font-medium">{evento.titulo}</p>
                  <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
                    <span>{evento.data}</span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {evento.participantes}
                    </span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Feed Principal */}
        <div className="lg:col-span-2 space-y-4">
          {/* Criar Post */}
          <Card>
            <CardContent className="py-4">
              <div className="flex gap-3">
                <Avatar>
                  <AvatarFallback className="bg-primary/20 text-primary">JS</AvatarFallback>
                </Avatar>
                <div className="flex-1 space-y-3">
                  <Textarea
                    placeholder={`Compartilhe algo com a comunidade em #${espacos.find(e => e.id === espacoAtivo)?.nome || "Geral"}...`}
                    value={novoPost}
                    onChange={(e) => setNovoPost(e.target.value)}
                    className="min-h-20 resize-none border-0 bg-secondary/50 focus-visible:ring-1"
                  />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                        <Image className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                        <Smile className="w-4 h-4" />
                      </Button>
                    </div>
                    <Button 
                      onClick={handlePostar}
                      disabled={!novoPost.trim()}
                      className="gap-2 bg-gradient-to-r from-primary to-amber-500"
                    >
                      <Send className="w-4 h-4" />
                      Publicar
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Posts */}
          <div className="space-y-4">
            {posts.map((post) => (
              <Card 
                key={post.id} 
                className={post.destaque ? "border-primary/30 bg-gradient-to-br from-primary/5 to-transparent" : ""}
              >
                <CardContent className="py-4">
                  {/* Header do Post */}
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <Avatar>
                        <AvatarFallback className={post.autor.isConsultor ? "bg-primary text-primary-foreground" : "bg-secondary"}>
                          {post.autor.avatar}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm">{post.autor.nome}</span>
                          {post.autor.isConsultor && (
                            <Badge className="bg-primary/20 text-primary border-0 text-xs gap-1">
                              <Crown className="w-3 h-3" />
                              Consultor
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span>{post.autor.empresa}</span>
                          <span>•</span>
                          <span>{post.tempo}</span>
                          <span>•</span>
                          <Badge variant="secondary" className="text-xs h-5">
                            #{post.espaco}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
                      <MoreHorizontal className="w-4 h-4" />
                    </Button>
                  </div>

                  {/* Conteúdo */}
                  <p className="text-sm whitespace-pre-wrap mb-4">{post.conteudo}</p>

                  {/* Ações */}
                  <div className="flex items-center justify-between pt-3 border-t border-border">
                    <div className="flex items-center gap-4">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={`gap-2 h-8 ${post.liked ? "text-red-500" : "text-muted-foreground"}`}
                        onClick={() => handleLike(post.id)}
                      >
                        <Heart className={`w-4 h-4 ${post.liked ? "fill-current" : ""}`} />
                        {post.likes}
                      </Button>
                      <Button variant="ghost" size="sm" className="gap-2 h-8 text-muted-foreground">
                        <MessageSquare className="w-4 h-4" />
                        {post.comentarios}
                      </Button>
                      <Button variant="ghost" size="sm" className="gap-2 h-8 text-muted-foreground">
                        <Share2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Sidebar Direita */}
        <div className="space-y-4">
          {/* Membros em Destaque */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                Top Contribuidores
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {membrosDestaque.map((membro, idx) => (
                <div key={membro.nome} className="flex items-center gap-3">
                  <div className="relative">
                    <Avatar>
                      <AvatarFallback className="bg-secondary">{membro.avatar}</AvatarFallback>
                    </Avatar>
                    <span className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      idx === 0 ? "bg-amber-500 text-white" :
                      idx === 1 ? "bg-gray-400 text-white" :
                      "bg-amber-700 text-white"
                    }`}>
                      {idx + 1}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{membro.nome}</p>
                    <p className="text-xs text-muted-foreground">{membro.empresa}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs">
                    {membro.contribuicoes}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Recursos */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-500" />
                Recursos da Comunidade
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button variant="ghost" className="w-full justify-start h-9 text-sm text-muted-foreground">
                📋 Templates compartilhados
              </Button>
              <Button variant="ghost" className="w-full justify-start h-9 text-sm text-muted-foreground">
                📚 Biblioteca de casos
              </Button>
              <Button variant="ghost" className="w-full justify-start h-9 text-sm text-muted-foreground">
                🎯 Desafios mensais
              </Button>
              <Button variant="ghost" className="w-full justify-start h-9 text-sm text-muted-foreground">
                🤝 Encontrar parceiros
              </Button>
            </CardContent>
          </Card>

          {/* Online agora */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  23 membros online
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex -space-x-2">
                {["CM", "AB", "JC", "PS", "ML", "RA"].map((avatar, idx) => (
                  <Avatar key={idx} className="w-8 h-8 border-2 border-background">
                    <AvatarFallback className="text-xs bg-secondary">{avatar}</AvatarFallback>
                  </Avatar>
                ))}
                <div className="w-8 h-8 rounded-full bg-secondary border-2 border-background flex items-center justify-center text-xs text-muted-foreground">
                  +17
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Comunidade;
