import {createHotmailHandler} from './handler.mjs';
Deno.serve(createHotmailHandler({
 SUPABASE_URL:Deno.env.get('SUPABASE_URL'),
 SUPABASE_ANON_KEY:Deno.env.get('SUPABASE_ANON_KEY'),
 SUPABASE_SERVICE_ROLE_KEY:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
 OUTLOOK_OWNER_EMAIL:Deno.env.get('OUTLOOK_OWNER_EMAIL'),
}));
