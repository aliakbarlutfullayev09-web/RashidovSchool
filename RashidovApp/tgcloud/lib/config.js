import { kv } from 'sdk/kv';

export const CONFIG = {
  STUDENT_WEBAPP_URL: 'https://rashidov-school.vercel.app',
  SUPPORT_USERNAME: 'mynus_x',
  BOT_USERNAME: 'RashidovSchool_bot',
};

let cachedSupabaseConfig = null;

export async function getSupabaseConfig() {
  if (cachedSupabaseConfig?.url && cachedSupabaseConfig?.key) {
    return cachedSupabaseConfig;
  }
  const [url, key] = await kv.getMany(['SUPABASE_URL', 'SUPABASE_KEY']);
  if (!url || !key) {
    throw new Error('SUPABASE_URL and SUPABASE_KEY are not set in tgcloud kv');
  }
  cachedSupabaseConfig = {
    url: String(url).trim().replace(/\/$/, ''),
    key: String(key).trim(),
  };
  return cachedSupabaseConfig;
}

export const STARS_PRICES = {
  5: 1250,
  100: 25000,
  400: 100000,
  600: 150000,
  1000: 250000,
  3500: 1000000,
};
