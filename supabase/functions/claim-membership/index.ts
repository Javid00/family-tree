import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader) return new Response('Unauthorized', { status: 401, headers: cors });
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return new Response('Unauthorized', { status: 401, headers: cors });
    const user = authData.user;
    if (!user.email_confirmed_at) return new Response('Email verification required', { status: 403, headers: cors });
    const email = user.email?.trim().toLowerCase();
    if (!email) return new Response('Unable to activate access', { status: 403, headers: cors });

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: invite, error: inviteError } = await admin
      .from('invites')
      .select('email,admin,used_by')
      .eq('email', email)
      .maybeSingle();
    if (inviteError || !invite) return new Response('Unable to activate access', { status: 403, headers: cors });
    if (invite.used_by && invite.used_by !== user.id) {
      return new Response('Unable to activate access', { status: 403, headers: cors });
    }
    if (!invite.used_by) {
      const { error: updateError } = await admin
        .from('invites')
        .update({ used_by: user.id, used_at: new Date().toISOString() })
        .eq('email', email);
      if (updateError) return new Response('Unable to activate access', { status: 403, headers: cors });
    }
    const { error: claimError } = await admin.auth.admin.updateUserById(user.id, {
      app_metadata: {
        ...user.app_metadata,
        member: true,
        admin: invite.admin === true,
      },
    });
    if (claimError) return new Response('Unable to activate access', { status: 403, headers: cors });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response('Unable to activate access', { status: 400, headers: cors });
  }
});
