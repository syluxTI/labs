# Disparo WhatsApp — BRL FOCUS (Brasília, 28–30/08/2026)

Campanha `focus_agosto` em `leads.whatsapp_blast`. Funil de 3 mensagens no
`whatsapp-webhook`; template disparado pelo `whatsapp-blast`.

## Fluxo

| Etapa | Mensagem | "Sim" (botão ou `1`) | "Não" (botão ou `2`) |
|---|---|---|---|
| 1 | Template (imagem + `{{customer_name}}`) — botões "Quero mais informações" / "Não tenho interesse" | **lead no Clint** → etapa 2 | `opted_out_at`, sem resposta |
| 2 | "Veja o que esse empresário disse:" + vídeo depoimento — "Quero participar" / "Não tenho interesse" | lead no Clint (se ainda não) → etapa 3 | `opted_out_at`, sem resposta |
| 3 | "Um convite especial do Ravell para você" + vídeo do Ravell — "Quero participar" / "Não tenho interesse" | lead no Clint (se ainda não) → etapa 4, **sem mensagem** | `opted_out_at`, sem resposta |

Lead no Clint = contato (achado ou criado por telefone) + tag
`disparo_focus_agosto` + deal na origin SDR, fase **NOVO LEAD** (mesma da
`salus_agosto`; `CLINT_SALUS_ORIGIN_ID` / `CLINT_SALUS_STAGE_LABEL`).
Criado no **primeiro "sim"** em qualquer etapa (botão ou `1` digitado), **uma vez** por telefone (claim em `reply_sent_at`); falhas ficam em
`clint_error` para reprocessar à mão.

Estado por linha: `funnel_stage` (1..4), `reply_outcome`
(`interested`/`not_interested`), `opted_out_at`, `clint_deal_id`, `clint_error`,
`reply_error`. Código: `_shared/focus-blast.ts` (constantes + classificador,
com teste), `whatsapp-webhook/index.ts` (`handleFocusReply`),
`whatsapp-blast/index.ts` (`FOCUS_CAMPAIGN_CONFIG`).

## Antes de disparar — checklist

1. **Template `focus_ago`** — verificado via Graph em 2026-08-26: existe em
   `pt_BR`, header IMAGE, corpo com variável **nomeada** `{{customer_name}}`,
   aceito nos dois edges (`/messages` e `/marketing_messages`). Nada a setar;
   os secrets abaixo só servem para sobrescrever os defaults:
   ```
   TEMPLATE_NAME_FOCUS_AGOSTO=focus_ago
   TEMPLATE_LANG_FOCUS_AGOSTO=pt_BR
   FOCUS_AGOSTO_EDGE=mm_lite                # ou cloud
   ```
   Número remetente: `+55 61 8470-0046` ("BRL Educação", qualidade GREEN,
   phone_number_id `1217081818155709`).
2. **Mídia no bucket público `whatsapp-media`** — os três arquivos foram
   subidos em 2026-08-27 e respondem 200 na URL pública:
   - `focus-agosto-header.jpg` — imagem do template (1080×640, 152 KB). Vai em
     TODO envio; a enviada na aprovação é só amostra. Ou `FOCUS_AGOSTO_HEADER_IMAGE=<url>`.
   - `focus-depoimento.mp4` — vídeo do Drive recodificado para 7,4 MB (o
     original tem 49 MB, acima dos 16 MB da Cloud API). Sem ele a msg 2 sai como
     texto com o link do Drive (fallback automático). Ou `FOCUS_VIDEO_DEPOIMENTO=<url>`.
   - `focus-ravell.mp4` — "Ravell - Chamada focus no show .m4v" (187 MB, 4K)
     recodificado para 9,7 MB, 720×1280, h264/aac. **Não há fallback**: sem o
     arquivo a etapa 3 falha (`reply_error`). Ou `FOCUS_VIDEO_RAVELL=<url>`.

   Cópias dos .mp4 recodificados ficam em `~/Área de trabalho/work-logs/`.
   Para (re)subir sem precisar da service_role — a CLI usa o login do
   `supabase link`:
   ```bash
   npx supabase storage ls ss:///whatsapp-media/ --experimental --linked
   npx supabase storage cp ./focus-ravell.mp4 ss:///whatsapp-media/focus-ravell.mp4 --experimental --linked
   ```
   Recodificar (ffmpeg via `pip install imageio-ffmpeg`, se não houver ffmpeg):
   ```bash
   ffmpeg -i entrada.m4v -map 0:v:0 -map 0:a:0 -vf scale=720:1280 -c:v libx264 -preset medium \
     -profile:v high -level 4.0 -pix_fmt yuv420p -crf 25 -maxrate 1300k -bufsize 2600k \
     -movflags +faststart -c:a aac -b:a 96k saida.mp4
   ```
3. Secrets já existentes que precisam estar em prod: `WHATSAPP_TOKEN`,
   `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_BLAST_TOKEN`,
   `CLINT_API_KEY`.
4. Merge em `main` → integração aplica a migração
   `20260827100000_focus_agosto_blast.sql` e deploya as functions. Conferir
   com `npx supabase migration list --linked`.

## Teste com um número

```bash
curl -s -X POST "$SUPABASE_URL/functions/v1/whatsapp-blast" \
  -H "x-blast-token: $WHATSAPP_BLAST_TOKEN" -H "Content-Type: application/json" \
  -d '{"campaign":"focus_agosto","test_to":"61999999999","test_nome":"Fulano"}'
```
Isso só envia o template — não cria linha. Para testar o funil inteiro, inserir
a linha antes (`campaign='focus_agosto'`, `template_status='sent'`) e responder
pelo celular.

## Disparo real

Planilha `.xlsx` com colunas `nome` e `telefone`:
```bash
curl -s -X POST "$SUPABASE_URL/functions/v1/whatsapp-blast" \
  -H "x-blast-token: $WHATSAPP_BLAST_TOKEN" \
  -F campaign=focus_agosto -F file=@lista.xlsx
```
1 envio/segundo, ~110 s por invocação; repetir a chamada (JSON
`{"campaign":"focus_agosto"}`) até `remaining` chegar a 0.

## Acompanhamento

```sql
select funnel_stage, reply_outcome, opted_out_at is not null as saiu,
       clint_deal_id is not null as no_clint, count(*)
from leads.whatsapp_blast where campaign = 'focus_agosto'
group by 1,2,3,4 order by 1,2;

-- leads que falharam no Clint (reprocessar à mão)
select phone, nome, clint_error from leads.whatsapp_blast
where campaign = 'focus_agosto' and reply_outcome = 'interested' and clint_deal_id is null;
```

Um telefone presente em mais de uma campanha responde pela **mais recente**
(`created_at`), então importar alguém da `salus_agosto` aqui move as respostas
dele para este funil.
