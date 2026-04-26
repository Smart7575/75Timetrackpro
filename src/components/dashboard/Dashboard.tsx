import React, { useState, useEffect } from 'react';
import { 
  Play, 
  Square, 
  Clock, 
  Calendar,
  TrendingUp, 
  Target, 
  PieChart,
  ChevronRight,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2
} from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType } from '../../firebase';
import { collection, query, where, orderBy, limit, onSnapshot, getDocs, Timestamp, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { Project, Activity, TimeRegistration, UserProfile } from '../../types';
import { useTimer } from '../../hooks/useTimer';
import { cn } from '../../lib/utils';
import { format, startOfWeek, endOfWeek, subWeeks, isWithinInterval } from 'date-fns';
import { toast } from 'sonner';
import { nl } from 'date-fns/locale';
import { useAuth } from '../../App';
import { useData } from '../../contexts/DataContext';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart as RePieChart,
  Pie
} from 'recharts';

export default function Dashboard() {
  const { profile } = useAuth();
  const { projects: allProjects, activities: allActivitiesData, loading: dataLoading } = useData();
  const { activeTimer, startTimer, stopTimer, formatTime } = useTimer();
  const [projects, setProjects] = useState<Project[]>([]);
  const [recentActivities, setRecentActivities] = useState<TimeRegistration[]>([]);
  const [weeklyRegistrations, setWeeklyRegistrations] = useState<TimeRegistration[]>([]);
  const [weeklyStats, setWeeklyStats] = useState({ total: 0, core: 0, additional: 0, nonProductive: 0 });
  const [dailyTotal, setDailyTotal] = useState(0);
  const [topProjects, setTopProjects] = useState<{ name: string, duration: number, color: string }[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedActivityId, setSelectedActivityId] = useState<string>('');
  const [activities, setActivities] = useState<Activity[]>([]);
  const [allActivities, setAllActivities] = useState<Activity[]>([]);

  const [isManualMode, setIsManualMode] = useState(false);
  const [manualStart, setManualStart] = useState('09:00');
  const [manualEnd, setManualEnd] = useState('10:00');
  const [manualNotes, setManualNotes] = useState('');
  const [timerNotes, setTimerNotes] = useState('');

  useEffect(() => {
    const activeProjects = allProjects
      .filter(p => p.status === 'active')
      .sort((a, b) => a.name.localeCompare(b.name));
    setProjects(activeProjects);
    setAllActivities(allActivitiesData);
  }, [allProjects, allActivitiesData]);

  useEffect(() => {
    if (!auth.currentUser) return;

    // Fetch Recent Activities
    const recentQuery = query(
      collection(db, 'timeRegistrations'),
      where('ownerId', '==', auth.currentUser.uid),
      orderBy('date', 'desc'),
      limit(5)
    );

    const recentUnsub = onSnapshot(recentQuery, (snap) => {
      setRecentActivities(snap.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          activityId: data.activityId || data.taskId 
        } as TimeRegistration;
      }));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'timeRegistrations');
    });

    // Fetch Weekly Stats
    const start = startOfWeek(new Date(), { weekStartsOn: 1 });
    const end = endOfWeek(new Date(), { weekStartsOn: 1 });
    const weeklyQuery = query(
      collection(db, 'timeRegistrations'),
      where('ownerId', '==', auth.currentUser.uid),
      where('date', '>=', format(start, 'yyyy-MM-dd')),
      where('date', '<=', format(end, 'yyyy-MM-dd') + 'T23:59:59.999Z')
    );
    const weeklyUnsub = onSnapshot(weeklyQuery, (snap) => {
      const regs = snap.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          activityId: data.activityId || data.taskId 
        } as TimeRegistration;
      });
      setWeeklyRegistrations(regs);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'timeRegistrations');
    });

    return () => {
      recentUnsub();
      weeklyUnsub();
    };
  }, []);

  // Calculate stats when registrations or task definitions change
  useEffect(() => {
    if (weeklyRegistrations.length === 0) {
      setWeeklyStats({ total: 0, core: 0, additional: 0, nonProductive: 0 });
      setDailyTotal(0);
      setTopProjects([]);
      return;
    }

    const total = weeklyRegistrations.reduce((acc, reg) => acc + reg.duration, 0);
    
    let core = 0;
    let additional = 0;
    let nonProductive = 0;

    weeklyRegistrations.forEach(reg => {
      const activity = allActivities.find(a => a.id === reg.activityId);
      const classification = activity?.type || reg.classification;
      if (classification === 'core') core += reg.duration;
      else if (classification === 'additional') additional += reg.duration;
      else if (classification === 'non-productive') nonProductive += reg.duration;
    });

    setWeeklyStats({ total, core, additional, nonProductive });

    // Calculate Daily Total
    const today = format(new Date(), 'yyyy-MM-dd');
    const todayTotal = weeklyRegistrations
      .filter(reg => format(new Date(reg.date), 'yyyy-MM-dd') === today)
      .reduce((acc, reg) => acc + reg.duration, 0);
    setDailyTotal(todayTotal);

    // Calculate Top Projects
    const projectMap = new Map<string, number>();
    weeklyRegistrations.forEach(reg => {
      const current = projectMap.get(reg.projectId) || 0;
      projectMap.set(reg.projectId, current + reg.duration);
    });
    
    const sorted = Array.from(projectMap.entries())
      .map(([id, duration]) => {
        const p = projects.find(proj => proj.id === id);
        return {
          name: p?.name || 'Onbekend',
          duration,
          color: p?.color || '#3b82f6'
        };
      })
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 10);
    
    setTopProjects(sorted);
  }, [weeklyRegistrations, allActivities, projects]);

  // Fetch activities when project changes
  useEffect(() => {
    if (!selectedProjectId) {
      setActivities([]);
      setSelectedActivityId('');
      return;
    }
    setSelectedActivityId('');
    const projectActivities = allActivitiesData
      .filter(a => a.projectId === selectedProjectId)
      .sort((a, b) => a.name.localeCompare(b.name));
    setActivities(projectActivities);
  }, [selectedProjectId, allActivitiesData]);

  const handleStartTimer = () => {
    const project = projects.find(p => p.id === selectedProjectId);
    const activity = activities.find(a => a.id === selectedActivityId);
    if (project && activity) {
      startTimer(project.id, project.name, activity.id, activity.name, activity.type, timerNotes);
      setTimerNotes(''); // Clear notes after starting
    }
  };

  const handleManualSave = async () => {
    if (!auth.currentUser || !selectedProjectId || !selectedActivityId) return;
    
    const project = projects.find(p => p.id === selectedProjectId);
    const activity = activities.find(a => a.id === selectedActivityId);
    if (!project || !activity) return;

    try {
      const today = format(new Date(), 'yyyy-MM-dd');
      const start = new Date(`${today}T${manualStart}:00`);
      const end = new Date(`${today}T${manualEnd}:00`);
      
      // If end is before start, assume it's next day or just error? 
      // For dashboard we assume same day.
      let duration = (end.getTime() - start.getTime()) / 1000;
      if (duration < 0) duration += 24 * 3600; // Handle overnight

      const regRef = doc(collection(db, 'timeRegistrations'));
      await setDoc(regRef, {
        id: regRef.id,
        ownerId: auth.currentUser.uid,
        projectId: selectedProjectId,
        activityId: selectedActivityId,
        coreSubTaskId: activity.coreSubTaskId || null,
        coreTaskId: activity.coreTaskId || null,
        date: new Date().toISOString(),
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        duration,
        classification: activity.type,
        notes: manualNotes || `Handmatige invoer: ${activity.name}`,
        type: 'manual',
        createdAt: serverTimestamp()
      });

      setIsManualMode(false);
      setManualNotes('');
      toast.success('Tijd handmatig geregistreerd');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'timeRegistrations');
    }
  };

  const formatDuration = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    return `${hrs}u ${mins}m`;
  };

  const formatTimeDisplay = (timeStr?: string) => {
    if (!timeStr) return '';
    if (timeStr.includes('T')) {
      try {
        return format(new Date(timeStr), 'HH:mm');
      } catch (e) {
        return timeStr;
      }
    }
    return timeStr;
  };

  const productivityScore = profile?.targetPercentages 
    ? Math.min(100, Math.round((weeklyStats.core / (weeklyStats.total || 1)) * (100 / (profile.targetPercentages.core / 100))))
    : 0;

  return (
    <div className="space-y-8">
      {/* Hero / Timer Section */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Start een nieuwe sessie</h2>
              <p className="text-slate-500 dark:text-slate-400">Selecteer een project en activiteit om te beginnen.</p>
            </div>
            {activeTimer && (
              <div className="flex items-center gap-3 px-4 py-2 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-full font-mono font-bold">
                <div className="w-2 h-2 bg-blue-600 rounded-full animate-pulse"></div>
                {formatTime(activeTimer.elapsed)}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Project</label>
              <select 
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              >
                <option value="">Selecteer Project</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Activiteit</label>
              <select 
                value={selectedActivityId}
                onChange={(e) => setSelectedActivityId(e.target.value)}
                disabled={!selectedProjectId}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all disabled:opacity-50"
              >
                <option value="">Selecteer Activiteit</option>
                {activities.map(a => <option key={a.id} value={a.id}>{a.name} ({a.type})</option>)}
              </select>
            </div>
            {!isManualMode && !activeTimer && (
              <div className="md:col-span-2 space-y-2 animate-in fade-in duration-300">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Notities (optioneel)</label>
                <input 
                  type="text" 
                  value={timerNotes}
                  onChange={(e) => setTimerNotes(e.target.value)}
                  placeholder="Wat ga je doen?"
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
            )}
            {activeTimer && activeTimer.notes && (
              <div className="md:col-span-2 p-3 bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-xl text-sm text-blue-700 dark:text-blue-300 italic">
                "{activeTimer.notes}"
              </div>
            )}
          </div>

          {isManualMode && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8 animate-in slide-in-from-top-2 duration-200">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Begintijd</label>
                <input 
                  type="time" 
                  value={manualStart}
                  onChange={(e) => setManualStart(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Eindtijd</label>
                <input 
                  type="time" 
                  value={manualEnd}
                  onChange={(e) => setManualEnd(e.target.value)}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div className="md:col-span-2 space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Notities (optioneel)</label>
                <input 
                  type="text" 
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="Wat heb je gedaan?"
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
            </div>
          )}

          <div className="flex gap-4">
            {isManualMode ? (
              <button 
                onClick={handleManualSave}
                disabled={!selectedProjectId || !selectedActivityId}
                className="flex-1 py-4 bg-green-600 hover:bg-green-700 text-white rounded-2xl font-bold flex items-center justify-center gap-3 transition-all shadow-lg shadow-green-500/20 disabled:opacity-50"
              >
                <CheckCircle2 size={20} />
                Opslaan
              </button>
            ) : activeTimer ? (
              <button 
                onClick={stopTimer}
                className="flex-1 py-4 bg-red-600 hover:bg-red-700 text-white rounded-2xl font-bold flex items-center justify-center gap-3 transition-all shadow-lg shadow-red-500/20"
              >
                <Square size={20} fill="currentColor" />
                Stop Timer
              </button>
            ) : (
              <button 
                onClick={handleStartTimer}
                disabled={!selectedProjectId || !selectedActivityId}
                className="flex-1 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold flex items-center justify-center gap-3 transition-all shadow-lg shadow-blue-500/20 disabled:opacity-50 disabled:shadow-none"
              >
                <Play size={20} fill="currentColor" />
                Start Timer
              </button>
            )}
            <button 
              onClick={() => setIsManualMode(!isManualMode)}
              className={cn(
                "px-6 py-4 rounded-2xl font-bold transition-all",
                isManualMode 
                  ? "bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white" 
                  : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
              )}
            >
              {isManualMode ? 'Annuleren' : 'Handmatig'}
            </button>
          </div>
        </div>

        {/* KPI Widgets */}
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-2xl">
                <Clock size={24} />
              </div>
              <span className="text-xs font-bold text-slate-500">{format(new Date(), 'EEEE d MMMM', { locale: nl })}</span>
            </div>
            <div className="text-3xl font-bold text-slate-900 dark:text-white mb-1">
              {formatDuration(dailyTotal + (activeTimer?.elapsed || 0))}
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400">Totaal vandaag</div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-2xl">
                <TrendingUp size={24} />
              </div>
              <span className="text-xs font-bold text-green-600 bg-green-50 dark:bg-green-900/20 px-2 py-1 rounded-lg">+12% vs vorige week</span>
            </div>
            <div className="text-3xl font-bold text-slate-900 dark:text-white mb-1">
              {formatDuration(weeklyStats.total + (activeTimer?.elapsed || 0))}
            </div>
            <div className="text-sm text-slate-500 dark:text-slate-400">Totaal deze week</div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 rounded-2xl">
                <Target size={24} />
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Doelen</div>
                <div className="text-xs font-bold text-slate-500">K: {profile?.targetPercentages?.core || 80}% | A: {profile?.targetPercentages?.additional || 20}%</div>
              </div>
            </div>
            <div className="flex items-end justify-between mb-1">
              <div className="text-3xl font-bold text-slate-900 dark:text-white">
                {Math.round((weeklyStats.core / (weeklyStats.total || 1)) * 100)}%
              </div>
              <div className="text-sm font-bold text-orange-500 pb-1">
                {Math.round((weeklyStats.additional / (weeklyStats.total || 1)) * 100)}%
              </div>
            </div>
            <div className="flex justify-between text-sm text-slate-500 dark:text-slate-400 mb-4">
              <span>Kerntaken</span>
              <span>Aanvullend</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-800 h-3 rounded-full overflow-hidden flex">
              <div 
                className="h-full bg-green-500 transition-all duration-1000" 
                style={{ width: `${(weeklyStats.core / (weeklyStats.total || 1)) * 100}%` }}
                title="Kerntaken"
              ></div>
              <div 
                className="h-full bg-orange-500 transition-all duration-1000" 
                style={{ width: `${(weeklyStats.additional / (weeklyStats.total || 1)) * 100}%` }}
                title="Aanvullend"
              ></div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats & Recent Section */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Recent Activities */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">Recente Activiteiten</h3>
            <button className="text-sm font-medium text-blue-600 hover:underline">Bekijk alles</button>
          </div>
          <div className="space-y-4">
            {recentActivities.length > 0 ? recentActivities.map((reg) => {
              const activity = allActivities.find(a => a.id === reg.activityId);
              const currentClassification = activity?.type || reg.classification;
              return (
                <div key={reg.id} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-all group">
                  <div className="flex items-center gap-4">
                    <div className={cn(
                      "w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold",
                      currentClassification === 'core' ? "bg-green-500" : currentClassification === 'additional' ? "bg-orange-500" : "bg-slate-400"
                    )}>
                      {currentClassification[0].toUpperCase()}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {projects.find(p => p.id === reg.projectId)?.name || 'Project'}
                        <span className="mx-2 text-slate-300">/</span>
                        <span className="text-slate-500 font-medium">{allActivities.find(a => a.id === reg.activityId)?.name || 'Activiteit'}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3 mt-1">
                        <div className="flex items-center gap-1">
                          <Calendar size={12} className="text-slate-400" />
                          {format(new Date(reg.date), 'd MMM yyyy', { locale: nl })}
                        </div>
                        {reg.startTime && reg.endTime && (
                          <div className="flex items-center gap-1">
                            <Clock size={12} className="text-slate-400" />
                            {formatTimeDisplay(reg.startTime)} - {formatTimeDisplay(reg.endTime)}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <div className="font-bold text-slate-900 dark:text-white">{formatDuration(reg.duration)}</div>
                      <div className="text-xs text-slate-500 uppercase tracking-wider">{currentClassification}</div>
                    </div>
                    <button className="p-2 bg-white dark:bg-slate-700 rounded-lg shadow-sm opacity-0 group-hover:opacity-100 transition-all">
                      <Play size={16} className="text-blue-600" fill="currentColor" />
                    </button>
                  </div>
                </div>
              );
            }) : (
              <div className="text-center py-12 text-slate-500">Geen recente activiteiten gevonden.</div>
            )}
          </div>
        </div>

        {/* Weekly Breakdown */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-6">Wekelijkse Verdeling</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RePieChart>
                <Pie
                  data={[
                    { name: 'Kern', value: weeklyStats.core, color: '#10b981' },
                    { name: 'Aanvullend', value: weeklyStats.additional, color: '#f59e0b' },
                    { name: 'Niet-productief', value: weeklyStats.nonProductive, color: '#94a3b8' }
                  ]}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {[
                    { color: '#10b981' },
                    { color: '#f59e0b' },
                    { color: '#94a3b8' }
                  ].map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: number) => [formatDuration(value), 'Duur']} />
              </RePieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-green-500 rounded-full"></div>
                <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Kerntaken</span>
              </div>
              <span className="text-sm font-bold">{formatDuration(weeklyStats.core)}</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-orange-500 rounded-full"></div>
                <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Aanvullend</span>
              </div>
              <span className="text-sm font-bold">{formatDuration(weeklyStats.additional)}</span>
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-slate-400 rounded-full"></div>
                <span className="text-sm font-medium text-slate-600 dark:text-slate-400">Niet-productief</span>
              </div>
              <span className="text-sm font-bold">{formatDuration(weeklyStats.nonProductive)}</span>
            </div>
          </div>

          <div className="mt-8 pt-8 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-4">Top Projecten</h4>
            <div className="space-y-4">
              {topProjects.map((p, i) => (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-slate-600 dark:text-slate-400 truncate max-w-[150px]">{p.name}</span>
                    <span className="text-slate-900 dark:text-white font-bold">{formatDuration(p.duration)}</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div 
                      className="h-full rounded-full transition-all duration-1000" 
                      style={{ 
                        width: `${(p.duration / (weeklyStats.total || 1)) * 100}%`,
                        backgroundColor: p.color 
                      }}
                    ></div>
                  </div>
                </div>
              ))}
              {topProjects.length === 0 && (
                <div className="text-center py-4 text-xs text-slate-400 italic">Geen projectdata voor deze week.</div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
