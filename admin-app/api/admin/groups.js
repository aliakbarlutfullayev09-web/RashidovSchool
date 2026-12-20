import crypto from 'node:crypto';
import { applyCorsHeaders } from '../_lib/telegramAuth.js';
import { requireStaffCaller } from '../_lib/adminGuard.js';

function generateInviteCode() {
  return crypto.randomBytes(6).toString('base64url').replace(/[^a-zA-Z0-9]/g, '').slice(0, 10);
}

export default async function handler(req, res) {
  applyCorsHeaders(req, res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  const env = process.env;
  const sbUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const sbServiceKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_KEY || '';
  if (!sbUrl || !sbServiceKey) {
    return res.status(500).json({ ok: false, error: 'Server configuration error' });
  }

  let caller;
  try {
    caller = await requireStaffCaller(req);
  } catch (err) {
    return res.status(err.status || 401).json({ ok: false, error: err?.message || 'Unauthorized' });
  }

  const sbHeaders = {
    apikey: sbServiceKey,
    Authorization: `Bearer ${sbServiceKey}`,
    'Content-Type': 'application/json',
  };

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const action = body.action;

    if (action === 'list') {
      const resp = await fetch(`${sbUrl}/rest/v1/rpc/admin_list_study_groups`, {
        method: 'POST',
        headers: sbHeaders,
        body: JSON.stringify({}),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to load groups' });
      }
      const data = await resp.json();
      return res.status(200).json(data);
    }

    if (action === 'create') {
      const name = String(body.name || '').trim();
      if (!name || name.length > 80) {
        return res.status(400).json({ ok: false, error: 'Group name must be 1–80 characters' });
      }
      const inviteCode = generateInviteCode();
      const resp = await fetch(`${sbUrl}/rest/v1/study_groups`, {
        method: 'POST',
        headers: { ...sbHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({
          name,
          invite_code: inviteCode,
          created_by: caller?.telegram_id ?? caller?.telegramId ?? null,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to create group' });
      }
      const rows = await resp.json();
      return res.status(200).json({ ok: true, group: rows?.[0] || null });
    }

    if (action === 'regenerate_link') {
      const groupId = Number(body.groupId);
      if (!Number.isInteger(groupId) || groupId <= 0) {
        return res.status(400).json({ ok: false, error: 'Invalid groupId' });
      }
      const inviteCode = generateInviteCode();
      const resp = await fetch(`${sbUrl}/rest/v1/study_groups?id=eq.${groupId}`, {
        method: 'PATCH',
        headers: { ...sbHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({
          invite_code: inviteCode,
          updated_at: new Date().toISOString(),
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to regenerate link' });
      }
      const rows = await resp.json();
      return res.status(200).json({ ok: true, group: rows?.[0] || null });
    }

    if (action === 'delete') {
      const groupId = Number(body.groupId);
      if (!Number.isInteger(groupId) || groupId <= 0) {
        return res.status(400).json({ ok: false, error: 'Invalid groupId' });
      }
      const resp = await fetch(`${sbUrl}/rest/v1/study_groups?id=eq.${groupId}`, {
        method: 'DELETE',
        headers: sbHeaders,
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to delete group' });
      }
      return res.status(200).json({ ok: true });
    }

    if (action === 'remove_member') {
      const groupId = Number(body.groupId);
      const telegramId = Number(body.telegramId);
      if (!Number.isInteger(groupId) || groupId <= 0 || !Number.isInteger(telegramId) || telegramId <= 0) {
        return res.status(400).json({ ok: false, error: 'Invalid parameters' });
      }
      const resp = await fetch(
        `${sbUrl}/rest/v1/study_group_members?group_id=eq.${groupId}&telegram_id=eq.${telegramId}`,
        { method: 'DELETE', headers: sbHeaders }
      );
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to remove member' });
      }
      return res.status(200).json({ ok: true });
    }

    if (action === 'move_member') {
      const telegramId = Number(body.telegramId);
      const targetGroupId = Number(body.targetGroupId);
      if (!Number.isInteger(telegramId) || telegramId <= 0 || !Number.isInteger(targetGroupId) || targetGroupId <= 0) {
        return res.status(400).json({ ok: false, error: 'Invalid parameters' });
      }
      const resp = await fetch(`${sbUrl}/rest/v1/study_group_members?telegram_id=eq.${telegramId}`, {
        method: 'PATCH',
        headers: { ...sbHeaders, Prefer: 'return=representation' },
        body: JSON.stringify({
          group_id: targetGroupId,
          joined_at: new Date().toISOString(),
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        return res.status(resp.status).json({ ok: false, error: errText || 'Failed to move member' });
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || 'Internal error' });
  }
}
