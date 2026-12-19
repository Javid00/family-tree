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
    const body = await request.json() as { id?: string };
    if (!body.id || !/^[0-9a-f-]{36}$/i.test(body.id)) {
      return new Response('Invalid person ID', { status: 400, headers: cors });
    }
    const { error } = await supabase.rpc('delete_person', { p_id: body.id });
    if (error) return new Response(error.message, { status: 400, headers: cors });
    const { data: files } = await supabase.storage.from('photos').list('', { search: body.id });
    const matching = (files ?? []).map((file) => file.name).filter((name) => name.startsWith(`${body.id}.`));
    if (matching.length) await supabase.storage.from('photos').remove(matching);
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response('Unable to delete person', { status: 400, headers: cors });
  }
});
