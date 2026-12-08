import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "create-test-user";
const log = createLogger(FN);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const t0 = performance.now();
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    })

    // Auth check: require admin role
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const token = authHeader.replace('Bearer ', '')
    const { data: claims, error: claimsError } = await supabase.auth.getClaims(token)
    if (claimsError || !claims?.claims?.sub) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const callerId = claims.claims.sub as string
    const { data: isAdmin } = await supabase.rpc('has_role', { _user_id: callerId, _role: 'admin' })
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: 'Forbidden - admin only' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    // Parse body para pegar email/senha customizados (opcional)
    let email = 'cliente.teste@vanguard.com.br'
    let password = 'ClienteTeste123!'
    let fullName = 'Cliente Teste Vanguard'
    
    try {
      const body = await req.json()
      if (body.email) email = body.email
      if (body.password) password = body.password
      if (body.fullName) fullName = body.fullName
    } catch {
      // Usar valores padrão
    }

    // Criar usuário de teste
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName }
    })

    if (authError) {
      if (authError.message.includes('already been registered')) {
        return new Response(
          JSON.stringify({ 
            success: false, 
            message: 'Usuário já existe com este email',
            email
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
      throw authError
    }

    // Aguardar trigger executar
    await new Promise(resolve => setTimeout(resolve, 500))

    // Buscar ou criar empresa teste
    let companyId: string | null = null
    const { data: testCompany } = await supabase
      .from('companies')
      .select('id')
      .eq('name', 'Empresa Cliente Teste')
      .maybeSingle()

    if (testCompany) {
      companyId = testCompany.id
    } else {
      const { data: newCompany, error: companyError } = await supabase
        .from('companies')
        .insert({
          name: 'Empresa Cliente Teste',
          trading_name: 'Cliente Teste',
          journey_status: 'client_pending_approval',
          segment: 'Tecnologia',
          is_active: true
        })
        .select('id')
        .single()
      
      if (!companyError && newCompany) {
        companyId = newCompany.id
      }
    }

    // Vincular usuário à empresa (pertença — Fase 3 TI-390)
    if (companyId) {
      await supabase
        .schema('shared')
        .from('users_companies')
        .upsert(
          { company_id: companyId, user_id: authData.user.id },
          { onConflict: 'company_id,user_id', ignoreDuplicates: true },
        )
    }

    // Adicionar role de cliente
    await supabase
      .schema('shared')
      .from('user_roles_v2')
      .upsert(
        { user_id: authData.user.id, product: 'vanguard', role: 'client' },
        { onConflict: 'user_id,product,role' },
      )

    log.info("success", { userId: authData.user.id, email, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({
        success: true,
        message: 'Cliente de teste criado com sucesso',
        user_id: authData.user.id,
        email,
        company_id: companyId
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error: unknown) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ success: false, error: 'Erro interno ao criar usuário de teste.' }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
