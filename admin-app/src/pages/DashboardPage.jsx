import React, { useState, useEffect } from 'react';
import StatsCard from '../components/StatsCard';
import RedZones from '../components/RedZones';
import { api } from '../api/supabase';
import { Users, BookOpen, ClipboardList, Star, RefreshCw } from 'lucide-react';
import GlassButton from '../components/liquid-glass/glass-button';
import { DashboardSkeleton } from '../components/Skeletons';

export default function DashboardPage({ user }) {
  const [stats, setStats] = useState(null);
  const [redZones, setRedZones] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [user]);

  const loadData = async () => {
    setLoading(true);
    const s = user?.role === 'superadmin' || user?.role === 'admin' 
      ? await api.getAllStats() 
      : await api.getSubjectStats(user?.assigned_subject_id || user?.subject?.id);
    const rz = await api.getRedZones(user?.assigned_subject_id || user?.subject?.id);
    setStats(s);
    setRedZones(rz);
    setLoading(false);
  };

  if (loading || !stats) {
    return <DashboardSkeleton />;
  }

  const title = user?.role === 'superadmin' || user?.role === 'admin'
    ? 'Umumiy platforma statistikasi'
    : `Fan statistikasi: ${user?.subject?.name || 'Biologiya'}`;

  return (
    <div className="space-y-6 text-white pb-24">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold text-white tracking-tight">
            {title}
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">Real vaqt rejimida yangilanadigan ko'rsatkichlar</p>
        </div>

        <GlassButton
          material="clear"
          size="sm"
          onClick={loadData}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Yangilash
        </GlassButton>
      </div>
      
      {/* 4 Stats Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard 
          icon={<Users className="w-5 h-5" />} 
          label="Jami o'quvchilar" 
          value={stats.total_students?.toLocaleString('ru-RU') || 0} 
          trend="+12%" 
          color="blue" 
        />
        <StatsCard 
          icon={<BookOpen className="w-5 h-5" />} 
          label="Yuklangan darslar" 
          value={stats.total_lessons || 0} 
          color="purple" 
        />
        <StatsCard 
          icon={<ClipboardList className="w-5 h-5" />} 
          label="Topshirilgan testlar" 
          value={stats.total_tests_taken?.toLocaleString('ru-RU') || 0} 
          trend="+5%" 
          color="green" 
        />
        <StatsCard 
          icon={<Star className="w-5 h-5" />} 
          label="O'rtacha yulduzlar" 
          value={stats.avg_score || 0} 
          color="yellow" 
        />
      </div>

      {/* Red Zones (Students at risk / difficult questions) */}
      <RedZones questions={redZones} />
    </div>
  );
}
