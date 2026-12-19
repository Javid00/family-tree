import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const authorization = request.headers.get('Authorization');
    if (!authorization) return new Response('Unauthorized', { status: 401, headers: cors });
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return new Response('Unauthorized', { status: 401, headers: cors });

    const body = await request.json() as { treeId?: string; email?: string; role?: string };
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const email = body.email?.trim().toLowerCase();
    if (!body.treeId || !uuid.test(body.treeId) || !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return new Response('Enter a valid email address.', { status: 400, headers: cors });
    }
    const { error: inviteError } = await userClient.rpc('invite_tree_member', {
      p_tree_id: body.treeId,
      p_email: email,
      p_role: body.role === 'admin' ? 'admin' : 'member',
    });
    if (inviteError) return new Response(inviteError.message, { status: 403, headers: cors });

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const siteUrl = Deno.env.get('SITE_URL');
    const { error: emailError } = await adminClient.auth.admin.inviteUserByEmail(
      email,
      siteUrl ? { redirectTo: siteUrl } : undefined,
    );
    const alreadyRegistered = emailError?.message.toLowerCase().includes('already') === true
      || emailError?.message.toLowerCase().includes('registered') === true;
    if (emailError && !alreadyRegistered) {
      return new Response(JSON.stringify({
        ok: true,
        emailSent: false,
        message: 'Invitation saved, but Supabase could not send email. Share the app URL with the invited user.',
      }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true, emailSent: !emailError }), {
      status: 200,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response('Unable to create invitation.', { status: 400, headers: cors });
  }
});
