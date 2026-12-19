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
    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) return new Response('Unauthorized', { status: 401, headers: cors });
    const body = await request.json() as { id?: string; treeId?: string };
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!body.id || !body.treeId || !uuid.test(body.id) || !uuid.test(body.treeId)) {
      return new Response('Invalid person ID', { status: 400, headers: cors });
    }
    const { error } = await supabase.rpc('delete_person', { p_tree_id: body.treeId, p_id: body.id });
    if (error) return new Response(error.message, { status: 400, headers: cors });
    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: files, error: listError } = await adminClient.storage.from('photos').list(body.treeId, { search: body.id });
    if (listError) return new Response(listError.message, { status: 500, headers: cors });
    const matching = (files ?? []).map((file) => `${body.treeId}/${file.name}`).filter((name) =>
      name.startsWith(`${body.treeId}/${body.id}.`),
    );
    if (matching.length) {
      const { error: removeError } = await adminClient.storage.from('photos').remove(matching);
      if (removeError) return new Response(removeError.message, { status: 500, headers: cors });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response('Unable to delete person', { status: 400, headers: cors });
  }
});
