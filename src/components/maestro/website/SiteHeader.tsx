import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExternalLink, Globe, FileText, Link2, ImageIcon, FormInput } from "lucide-react";
import type { ScrapedWebsiteData } from "@/hooks/maestro/useWebsiteAnalysis";

interface SiteHeaderProps {
  data: ScrapedWebsiteData;
}

export function SiteHeader({ data }: SiteHeaderProps) {
  const { site, content, links, images, ctas } = data;

  return (
    <Card className="overflow-hidden">
      {/* Banner: og:image or gradient fallback */}
      {site.ogImage ? (
        <div className="h-32 bg-muted relative">
          <img
            src={site.ogImage}
            alt=""
            className="w-full h-full object-cover"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent" />
        </div>
      ) : (
        <div className="h-20 bg-gradient-to-r from-blue-600 via-cyan-500 to-teal-400" />
      )}

      <CardContent className="relative px-6 pb-6">
        {/* Favicon + domain */}
        <div className="flex items-center gap-3 mt-3">
          {site.favicon ? (
            <img
              src={site.favicon.startsWith("http") ? site.favicon : `${site.url}${site.favicon}`}
              alt=""
              className="w-8 h-8 rounded"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <div className="w-8 h-8 rounded bg-primary/10 flex items-center justify-center">
              <Globe className="w-4 h-4 text-primary" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-xl font-bold truncate">
                  {site.title || site.domain}
                </h2>
                <p className="text-sm text-muted-foreground">{site.domain}</p>
              </div>
              <a href={site.url} target="_blank" rel="noopener noreferrer" className="flex-shrink-0">
                <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                  <ExternalLink className="w-3.5 h-3.5" />
                  Visitar
                </Button>
              </a>
            </div>
          </div>
        </div>

        {/* Meta description */}
        {site.metaDescription && (
          <p className="text-sm text-muted-foreground leading-relaxed mt-3 max-w-2xl">
            {site.metaDescription}
          </p>
        )}

        {/* Info badges */}
        <div className="flex flex-wrap gap-2 mt-3">
          {site.language && (
            <Badge variant="outline" className="text-xs">
              {site.language.toUpperCase()}
            </Badge>
          )}
          {site.ogTitle && site.ogTitle !== site.title && (
            <Badge variant="secondary" className="text-xs">OG configurado</Badge>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-4 pt-4 mt-3 border-t">
          <div className="text-center">
            <p className="text-2xl font-bold">{content.wordCount.toLocaleString("pt-BR")}</p>
            <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
              <FileText className="w-3 h-3" /> Palavras
            </p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold">{links.internalCount + links.externalCount}</p>
            <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
              <Link2 className="w-3 h-3" /> Links
            </p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold">{images.totalCount}</p>
            <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
              <ImageIcon className="w-3 h-3" /> Imagens
            </p>
          </div>
          <div className="text-center">
            <p className="text-2xl font-bold">{ctas.forms}</p>
            <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
              <FormInput className="w-3 h-3" /> Formulários
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
