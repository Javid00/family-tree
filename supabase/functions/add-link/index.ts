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
    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return new Response('Unauthorized', { status: 401, headers: cors });
    const body = await request.json() as { treeId?: string; kind?: string; a?: string; b?: string };
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!body.treeId || !body.kind || !body.a || !body.b
      || !uuid.test(body.treeId) || !uuid.test(body.a) || !uuid.test(body.b)) {
      return new Response('Invalid link', { status: 400, headers: cors });
    }
    const { error } = await supabase.rpc('add_link', {
      p_tree_id: body.treeId,
      p_kind: body.kind,
      p_a: body.a,
      p_b: body.b,
    });
    if (error) return new Response(error.message, { status: 400, headers: cors });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response('Invalid link', { status: 400, headers: cors });
  }
});
