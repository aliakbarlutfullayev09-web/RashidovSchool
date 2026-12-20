import { SECRETS } from './secrets.js';

const env = globalThis.process?.env || {};

export const CONFIG = {
  SUPABASE_URL: (env.SUPABASE_URL || SECRETS.SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, ''),
  SUPABASE_KEY: env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_KEY || SECRETS.SUPABASE_SERVICE_ROLE_KEY || '',
  ADMIN_WEBAPP_URL: env.ADMIN_WEBAPP_URL || 'https://rashidov-school-12a2.vercel.app/',
  STUDENT_BOT_TOKEN: env.STUDENT_BOT_TOKEN || env.BOT_TOKEN || SECRETS.STUDENT_BOT_TOKEN || '',
};
