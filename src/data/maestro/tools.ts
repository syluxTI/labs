import {
  BarChart3,
  BookMarked,
  FileText,
  Globe,
  Instagram,
  Linkedin,
  Megaphone,
  Music2,
  Star,
  Target,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface ToolDef {
  id: number;
  title: string;
  description: string;
  icon: LucideIcon;
  iconGradient: string;
  path: string;
}

export const MAESTRO_TOOLS: ToolDef[] = [
  {
    id: 1,
    title: 'Biblioteca de Prompts',
    description: 'Todos os prompts do curso em um só lugar, prontos para copiar e adaptar.',
    icon: BookMarked,
    iconGradient: 'from-primary to-primary/60',
    path: '/maestro/biblioteca-prompts',
  },
  {
    id: 2,
    title: 'Script de Vendas',
    description: 'Gere um script comercial em 5 etapas (abertura → fechamento) + respostas a objeções.',
    icon: FileText,
    iconGradient: 'from-red-500 to-orange-500',
    path: '/maestro/script-vendas',
  },
  {
    id: 3,
    title: 'Perfil do Vendedor Ideal',
    description: 'Método Maestro — Soft / Hard / Fit, red flags, triagem e teste prático para contratar.',
    icon: Users,
    iconGradient: 'from-emerald-500 to-teal-500',
    path: '/maestro/vendedor-ideal',
  },
  {
    id: 4,
    title: 'Análise de Instagram',
    description: 'Analise qualquer perfil do Instagram e receba insights estratégicos com Maestro.',
    icon: Instagram,
    iconGradient: 'from-purple-500 to-pink-500',
    path: '/maestro/instagram',
  },
  {
    id: 5,
    title: 'Análise de Website',
    description: 'Analise o conteúdo e a mensagem do seu site com Maestro — clareza, tom e foco.',
    icon: Globe,
    iconGradient: 'from-blue-500 to-cyan-500',
    path: '/maestro/website',
  },
  {
    id: 6,
    title: 'Análise de LinkedIn',
    description: 'Otimize seu perfil, headline e personal branding com Maestro.',
    icon: Linkedin,
    iconGradient: 'from-[#0A66C2] to-[#00A0DC]',
    path: '/maestro/linkedin',
  },
  {
    id: 7,
    title: 'Análise de Google Reviews',
    description: 'Busque uma empresa e receba análise qualitativa das avaliações do Google.',
    icon: Star,
    iconGradient: 'from-yellow-500 to-orange-500',
    path: '/maestro/google-reviews',
  },
  {
    id: 8,
    title: 'Análise de TikTok',
    description: 'Analise vídeos, sons, hashtags e duração ideal — insights focados em retenção.',
    icon: Music2,
    iconGradient: 'from-[#FF0050] to-[#00F2EA]',
    path: '/maestro/tiktok',
  },
  {
    id: 9,
    title: 'Prospecção B2B-B2C',
    description: 'Em breve.',
    icon: Target,
    iconGradient: 'from-amber-500 to-orange-500',
    path: '',
  },
  {
    id: 10,
    title: 'Benchmark de Concorrentes',
    description: 'Em breve.',
    icon: BarChart3,
    iconGradient: 'from-indigo-500 to-violet-500',
    path: '',
  },
  {
    id: 11,
    title: 'Gestor de Tráfego',
    description: 'Em breve.',
    icon: Megaphone,
    iconGradient: 'from-sky-500 to-blue-600',
    path: '',
  },
];
