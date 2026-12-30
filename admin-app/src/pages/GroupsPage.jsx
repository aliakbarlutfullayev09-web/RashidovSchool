import React, { useState, useEffect, useCallback } from 'react';
import {
  School, Plus, Copy, Check, RefreshCw, Trash2,
  ChevronDown, ChevronUp, Clock, Flame, UserMinus, ArrowRightLeft, Loader2
} from 'lucide-react';
import { adminGroupsApi } from '../api/supabase';
import GlassButton from '../components/liquid-glass/glass-button';

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || 'Rashidovschool_bot';

function buildInviteLink(inviteCode) {
  return `https://t.me/${BOT_USERNAME}?startapp=group_${inviteCode}`;
}

export default function GroupsPage() {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [expandedGroupId, setExpandedGroupId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (msg, tone = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 2800);
  };

  const loadGroups = useCallback(async () => {
    setLoading(true);
    const res = await adminGroupsApi.list();
    if (res?.ok && Array.isArray(res.groups)) {
      setGroups(res.groups);
      if (res.groups.length > 0 && expandedGroupId === null) {
        setExpandedGroupId(res.groups[0].id);
      }
    } else if (res?.error) {
      showToast(res.error, 'error');
    }
    setLoading(false);
  }, [expandedGroupId]);

  useEffect(() => {
    loadGroups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    const res = await adminGroupsApi.create(trimmed);
    setCreating(false);
    if (res?.ok) {
      setNewName('');
      showToast('Guruh yaratildi!');
      if (res.group?.id) setExpandedGroupId(res.group.id);
      await loadGroups();
    } else {
      showToast(res?.error || 'Guruh yaratishda xatolik', 'error');
    }
  };

  const handleCopy = async (group) => {
    const link = buildInviteLink(group.invite_code);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(group.id);
      showToast('Havola nusxalandi!');
      setTimeout(() => setCopiedId((prev) => (prev === group.id ? null : prev)), 2000);
    } catch {
      window.prompt('Taklif havolasi:', link);
    }
  };

  const handleRegenerate = async (group) => {
    if (!window.confirm(`«${group.name}» uchun yangi havola yaratilsinmi? Eski havola ishlamay qoladi.`)) return;
    setBusyId(`regen-${group.id}`);
    const res = await adminGroupsApi.regenerateLink(group.id);
    setBusyId(null);
    if (res?.ok) {
      showToast('Yangi havola yaratildi!');
      await loadGroups();
    } else {
      showToast(res?.error || 'Xatolik', 'error');
    }
  };

  const handleDeleteGroup = async (group) => {
    if (!window.confirm(`«${group.name}» guruhini o‘chirmoqchimisiz? Undagi barcha a’zolar chiqariladi.`)) return;
    setBusyId(`del-${group.id}`);
    const res = await adminGroupsApi.deleteGroup(group.id);
    setBusyId(null);
    if (res?.ok) {
      showToast('Guruh o‘chirildi');
      if (expandedGroupId === group.id) setExpandedGroupId(null);
      await loadGroups();
    } else {
      showToast(res?.error || 'Xatolik', 'error');
    }
  };

  const handleRemoveMember = async (group, member) => {
    if (!window.confirm(`${member.full_name || member.telegram_id} ni «${group.name}» guruhidan chiqarasizmi?`)) return;
    setBusyId(`rm-${member.telegram_id}`);
    const res = await adminGroupsApi.removeMember(group.id, member.telegram_id);
    setBusyId(null);
    if (res?.ok) {
      showToast('O‘quvchi chiqarildi');
      await loadGroups();
    } else {
      showToast(res?.error || 'Xatolik', 'error');
    }
  };

  const handleMoveMember = async (member, targetGroupId) => {
    const tid = Number(targetGroupId);
    if (!tid) return;
    setBusyId(`mv-${member.telegram_id}`);
    const res = await adminGroupsApi.moveMember(member.telegram_id, tid);
    setBusyId(null);
    if (res?.ok) {
      showToast('O‘quvchi boshqa guruhga ko‘chirildi');
      await loadGroups();
    } else {
      showToast(res?.error || 'Xatolik', 'error');
    }
  };

  return (
    <div className="space-y-6 select-none">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black tracking-tight flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
              <School className="w-5 h-5" />
            </span>
            Guruhlar
          </h2>
          <p className="text-xs text-[#8E8E93] mt-1">
            Guruh yaratish, taklif havolalarini boshqarish va haftalik Pomodoro reytingini ko‘rish
          </p>
        </div>

        <GlassButton
          type="button"
          material="clear"
          size="sm"
          onClick={loadGroups}
          disabled={loading}
          icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          className="self-start sm:self-auto"
        >
          Yangilash
        </GlassButton>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`px-4 py-2.5 rounded-2xl border text-xs font-bold ${
            toast.tone === 'error'
              ? 'bg-red-500/15 border-red-500/30 text-red-400'
              : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Create Group Form */}
      <form
        onSubmit={handleCreate}
        className="bg-[#1C1C1E] border border-white/[0.08] rounded-[28px] p-4 sm:p-5 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          maxLength={80}
          placeholder="Yangi guruh nomi (masalan: Biologiya 11-A)"
          className="flex-1 bg-[#2C2C2E] border border-white/10 focus:border-[#007AFF] rounded-full px-5 py-2.5 text-sm outline-none placeholder:text-[#8E8E93]"
        />
        <GlassButton
          type="submit"
          material="tinted"
          size="md"
          disabled={!newName.trim() || creating}
          icon={creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          className="bg-[#007AFF] text-white shrink-0"
        >
          Guruh yaratish
        </GlassButton>
      </form>

      {/* Groups List */}
      {loading && groups.length === 0 ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-[#1C1C1E] border border-white/[0.06] rounded-[28px] p-5 animate-pulse space-y-3">
              <div className="h-5 w-48 bg-white/10 rounded-lg" />
              <div className="h-3 w-72 bg-white/5 rounded-md" />
            </div>
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="bg-[#1C1C1E] border border-white/[0.08] rounded-[28px] p-10 text-center space-y-2">
          <School className="w-10 h-10 text-[#8E8E93] mx-auto opacity-50" />
          <h3 className="font-bold text-sm">Hozircha guruhlar yo‘q</h3>
          <p className="text-xs text-[#8E8E93]">Yuqoridagi maydon orqali birinchi guruhni yarating.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const isExpanded = expandedGroupId === group.id;
            const otherGroups = groups.filter((g) => g.id !== group.id);
            const inviteLink = buildInviteLink(group.invite_code);

            return (
              <div
                key={group.id}
                className="bg-[#1C1C1E] border border-white/[0.08] rounded-[28px] overflow-hidden"
              >
                {/* Group Header Row */}
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => setExpandedGroupId(isExpanded ? null : group.id)}
                    className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="w-11 h-11 rounded-2xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0 font-black text-base">
                      {(group.name || 'G').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-extrabold truncate">{group.name}</h3>
                      <div className="flex items-center flex-wrap gap-3 text-xs text-[#8E8E93] mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <School className="w-3.5 h-3.5 text-blue-400" />
                          {group.member_count || 0} o‘quvchi
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-blue-400" />
                          Haftalik: {group.total_weekly_minutes || 0} daq
                        </span>
                      </div>
                    </div>
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-[#8E8E93] shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-[#8E8E93] shrink-0" />
                    )}
                  </button>

                  {/* Actions */}
                  <div className="flex items-center flex-wrap gap-2 shrink-0">
                    <GlassButton
                      type="button"
                      material="tinted"
                      size="sm"
                      onClick={() => handleCopy(group)}
                      icon={copiedId === group.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      className="bg-[#007AFF]/20 text-blue-400"
                      title={inviteLink}
                    >
                      {copiedId === group.id ? 'Nusxalandi' : 'Havolani nusxalash'}
                    </GlassButton>

                    <GlassButton
                      type="button"
                      material="clear"
                      size="sm"
                      onClick={() => handleRegenerate(group)}
                      disabled={busyId === `regen-${group.id}`}
                      icon={<RefreshCw className={`w-3.5 h-3.5 ${busyId === `regen-${group.id}` ? 'animate-spin' : ''}`} />}
                      title="Yangi havola yaratish"
                    >
                      <span className="hidden sm:inline">Yangilash</span>
                    </GlassButton>

                    <GlassButton
                      type="button"
                      material="tinted"
                      size="icon-sm"
                      pull={false}
                      onClick={() => handleDeleteGroup(group)}
                      disabled={busyId === `del-${group.id}`}
                      className="bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white"
                      title="Guruhni o‘chirish"
                      aria-label="Guruhni o‘chirish"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </GlassButton>
                  </div>
                </div>

                {/* Invite Link Preview */}
                <div className="px-4 sm:px-5 pb-3 -mt-1">
                  <div className="px-3 py-2 rounded-xl bg-[#121214] border border-white/[0.06] text-[11px] font-mono text-[#8E8E93] truncate">
                    {inviteLink}
                  </div>
                </div>

                {/* Members List */}
                {isExpanded && (
                  <div className="border-t border-white/[0.06] p-4 sm:p-5 space-y-2.5 bg-[#161618]/50">
                    {(group.members || []).length === 0 ? (
                      <p className="text-xs text-[#8E8E93] text-center py-4">
                        Hozircha bu guruhda o‘quvchilar yo‘q. Havolani ularga yuboring.
                      </p>
                    ) : (
                      (group.members || []).map((member, idx) => (
                        <div
                          key={member.telegram_id}
                          className="rounded-2xl bg-[#1C1C1E] border border-white/[0.06] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-7 h-7 rounded-xl bg-[#2C2C2E] text-xs font-black flex items-center justify-center shrink-0">
                              {member.rank || idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-bold truncate">
                                {member.full_name || 'Student'}
                              </p>
                              <div className="flex items-center flex-wrap gap-2 text-[11px] text-[#8E8E93]">
                                {member.username && <span>@{member.username}</span>}
                                <span className="inline-flex items-center gap-0.5">
                                  <Flame className="w-3 h-3 text-amber-400" />
                                  {member.streak_days || 0} kun
                                </span>
                                <span className="inline-flex items-center gap-0.5 text-blue-400 font-bold">
                                  <Clock className="w-3 h-3" />
                                  {member.weekly_minutes || 0} daq / hafta
                                </span>
                                {member.is_focusing && (
                                  <span className="text-emerald-400 font-bold">• Diqqatda</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {otherGroups.length > 0 && (
                              <div className="relative flex items-center">
                                <ArrowRightLeft className="w-3.5 h-3.5 text-[#8E8E93] absolute left-2.5 pointer-events-none" />
                                <select
                                  value=""
                                  disabled={busyId === `mv-${member.telegram_id}`}
                                  onChange={(e) => handleMoveMember(member, e.target.value)}
                                  className="pl-7 pr-3 py-1.5 rounded-full bg-[#2C2C2E] border border-white/10 text-[11px] font-bold text-white outline-none cursor-pointer"
                                >
                                  <option value="">Ko‘chirish...</option>
                                  {otherGroups.map((og) => (
                                    <option key={og.id} value={og.id}>
                                      {og.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            <GlassButton
                              type="button"
                              material="tinted"
                              size="icon-sm"
                              pull={false}
                              onClick={() => handleRemoveMember(group, member)}
                              disabled={busyId === `rm-${member.telegram_id}`}
                              className="bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white"
                              title="Guruhdan chiqarish"
                              aria-label="Guruhdan chiqarish"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </GlassButton>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
