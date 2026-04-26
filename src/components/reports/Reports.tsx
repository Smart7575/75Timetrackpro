import React, { useState, useEffect } from 'react';
import { 
  BarChart3, 
  Download, 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight,
  TrendingUp,
  Target,
  PieChart as PieChartIcon,
  FileSpreadsheet,
  FileText,
  Filter
} from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType } from '../../firebase';
import { collection, query, where, onSnapshot, orderBy, doc } from 'firebase/firestore';
import { TimeRegistration, Project, UserProfile, Activity, CoreTask, CoreSubTask } from '../../types';
import { useData } from '../../contexts/DataContext';
import { cn } from '../../lib/utils';
import { 
  format, 
  startOfMonth, 
  endOfMonth, 
  subMonths, 
  addMonths, 
  eachDayOfInterval,
  isSameDay,
  startOfWeek,
  endOfWeek
} from 'date-fns';
import { nl } from 'date-fns/locale';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie,
  LineChart,
  Line,
  Legend,
  LabelList
} from 'recharts';
import { toast } from 'sonner';

export default function Reports() {
  const { 
    projects: allProjects, 
    activities: allActivities, 
    coreTasks: allCoreTasks, 
    coreSubTasks: allCoreSubTasks,
    loading: dataLoading 
  } = useData();
  const [registrations, setRegistrations] = useState<TimeRegistration[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [coreTasks, setCoreTasks] = useState<CoreTask[]>([]);
  const [coreSubTasks, setCoreSubTasks] = useState<CoreSubTask[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  useEffect(() => {
    setProjects(allProjects);
    setActivities(allActivities);
    setCoreTasks(allCoreTasks);
    setCoreSubTasks(allCoreSubTasks);
  }, [allProjects, allActivities, allCoreTasks, allCoreSubTasks]);

  useEffect(() => {
    if (!auth.currentUser) return;

    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);

    const regsQuery = query(
      collection(db, 'timeRegistrations'),
      where('ownerId', '==', auth.currentUser.uid),
      where('date', '>=', format(start, 'yyyy-MM-dd')),
      where('date', '<=', format(end, 'yyyy-MM-dd') + 'T23:59:59.999Z'),
      orderBy('date', 'asc')
    );

    const regsUnsub = onSnapshot(regsQuery, (snap) => {
      setRegistrations(snap.docs.map(doc => {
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

    // Fetch Profile
    const profileUnsub = onSnapshot(doc(db, 'users', auth.currentUser.uid), (snap) => {
      if (snap.exists()) setProfile(snap.data() as UserProfile);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${auth.currentUser?.uid}`);
    });

    return () => {
      regsUnsub();
      profileUnsub();
    };
  }, [currentMonth]);

  const getClassification = (reg: TimeRegistration) => {
    const activity = activities.find(a => a.id === reg.activityId);
    return activity?.type || reg.classification;
  };

  const dailyData = eachDayOfInterval({
    start: startOfMonth(currentMonth),
    end: endOfMonth(currentMonth)
  }).map(day => {
    const dayRegs = registrations.filter(r => isSameDay(new Date(r.date), day));
    return {
      name: format(day, 'd'),
      core: dayRegs.filter(r => getClassification(r) === 'core').reduce((acc, r) => acc + r.duration / 3600, 0),
      additional: dayRegs.filter(r => getClassification(r) === 'additional').reduce((acc, r) => acc + r.duration / 3600, 0),
      nonProductive: dayRegs.filter(r => getClassification(r) === 'non-productive').reduce((acc, r) => acc + r.duration / 3600, 0)
    };
  });

  const projectData = projects.map(p => {
    const duration = registrations.filter(r => r.projectId === p.id).reduce((acc, r) => acc + r.duration / 3600, 0);
    return { name: p.name, value: duration, color: p.color };
  }).filter(p => p.value > 0);

  const coreTaskReportData = coreTasks.map(ct => {
    const duration = registrations.filter(r => r.coreTaskId === ct.id).reduce((acc, r) => acc + r.duration / 3600, 0);
    return { name: ct.name, value: duration, color: ct.color };
  }).filter(ct => ct.value > 0);

  const coreSubTaskReportData = coreSubTasks.map(cst => {
    const duration = registrations.filter(r => r.coreSubTaskId === cst.id).reduce((acc, r) => acc + r.duration / 3600, 0);
    const parentTask = coreTasks.find(ct => ct.id === cst.coreTaskId);
    return { 
      name: `${parentTask?.name || 'Onbekend'} - ${cst.name}`, 
      value: duration, 
      color: parentTask?.color || '#3b82f6' 
    };
  }).filter(cst => cst.value > 0);

  const totalDuration = registrations.reduce((acc, r) => acc + r.duration, 0);
  const coreDuration = registrations.filter(r => getClassification(r) === 'core').reduce((acc, r) => acc + r.duration, 0);
  const additionalDuration = registrations.filter(r => getClassification(r) === 'additional').reduce((acc, r) => acc + r.duration, 0);

  const formatDuration = (decimalHours: number) => {
    const totalMinutes = Math.round(decimalHours * 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    
    if (hours === 0) return `${minutes}m`;
    if (minutes === 0) return `${hours}u`;
    return `${hours}u ${minutes}m`;
  };

  const exportToCSV = () => {
    const headers = ['Datum', 'Project', 'Activiteit ID', 'Duur (sec)', 'Classificatie', 'Notities', 'Kerntaak ID', 'Kernsubtaak ID'];
    const rows = registrations.map(r => [
      format(new Date(r.date), 'yyyy-MM-dd'),
      projects.find(p => p.id === r.projectId)?.name || 'Onbekend',
      r.activityId,
      r.duration,
      r.classification,
      r.notes || '',
      r.coreTaskId || '',
      r.coreSubTaskId || ''
    ]);
    
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `timetrack_report_${format(currentMonth, 'yyyy_MM')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('CSV Export gestart');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white">Rapportages & Analyses</h2>
          <p className="text-slate-500 dark:text-slate-400">Krijg diepgaand inzicht in je tijdsbesteding en productiviteit.</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={exportToCSV}
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all"
          >
            <FileSpreadsheet size={20} />
            CSV Export
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-blue-500/20">
            <Download size={20} />
            PDF Rapport
          </button>
        </div>
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <button 
          onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
          className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
        >
          <ChevronLeft size={24} />
        </button>
        <div className="px-8 text-xl font-bold text-slate-800 dark:text-slate-200 min-w-[200px] text-center">
          {format(currentMonth, 'MMMM yyyy', { locale: nl })}
        </div>
        <button 
          onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
          className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
        >
          <ChevronRight size={24} />
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-2">Totaal Uren</div>
          <div className="text-3xl font-bold text-slate-900 dark:text-white">{Math.round(totalDuration / 3600)} uren</div>
          <div className="mt-2 text-xs text-slate-500">Geregistreerd in {format(currentMonth, 'MMMM', { locale: nl })}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-2">Kerntaken</div>
          <div className="text-3xl font-bold text-green-600">{Math.round((coreDuration / (totalDuration || 1)) * 100)}%</div>
          <div className="mt-2 text-xs text-slate-500">Streefwaarde: {profile?.targetPercentages?.core || 80}%</div>
        </div>
        <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-2">Aanvullend</div>
          <div className="text-3xl font-bold text-orange-600">{Math.round((additionalDuration / (totalDuration || 1)) * 100)}%</div>
          <div className="mt-2 text-xs text-slate-500">Streefwaarde: {profile?.targetPercentages?.additional || 20}%</div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-8">
        {/* Daily Activity Chart */}
        <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-xl font-bold mb-6">Dagelijkse Activiteit (Uren)</h3>
          <div className="h-[500px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <Tooltip 
                  cursor={{ fill: '#f1f5f9' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  formatter={(value: number) => [formatDuration(value), 'Duur']}
                />
                <Legend verticalAlign="top" height={36}/>
                <Bar name="Kerntaken" dataKey="core" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                <Bar name="Aanvullend" dataKey="additional" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                <Bar name="Niet-productief" dataKey="nonProductive" stackId="a" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Project Distribution Chart */}
        <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-xl font-bold mb-6">Uren per Project</h3>
          <div className="h-[400px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart 
                data={projectData} 
                layout="vertical" 
                margin={{ left: 40, right: 40 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" axisLine={false} tickLine={false} hide />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  axisLine={false} 
                  tickLine={false} 
                  width={150}
                  tick={{ fontSize: 12, fontWeight: 'bold' }}
                />
                <Tooltip 
                  cursor={{ fill: '#f1f5f9' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  formatter={(value: number) => [formatDuration(value), 'Duur']}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}>
                  {projectData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                  <LabelList 
                    dataKey="value" 
                    position="right" 
                    formatter={(value: number) => {
                      const total = projectData.reduce((acc, p) => acc + p.value, 0);
                      const percentage = ((value / (total || 1)) * 100).toFixed(0);
                      return `${formatDuration(value)} (${percentage}%)`;
                    }}
                    style={{ fontSize: '10px', fontWeight: 'bold', fill: '#64748b' }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Core Task Distribution Chart */}
        <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-xl font-bold mb-6">Uren per Kerntaak</h3>
          <div className="h-[400px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart 
                data={coreTaskReportData} 
                layout="vertical" 
                margin={{ left: 40, right: 40 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" axisLine={false} tickLine={false} hide />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  axisLine={false} 
                  tickLine={false} 
                  width={150}
                  tick={{ fontSize: 12, fontWeight: 'bold' }}
                />
                <Tooltip 
                  cursor={{ fill: '#f1f5f9' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  formatter={(value: number) => [formatDuration(value), 'Duur']}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}>
                  {coreTaskReportData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                  <LabelList 
                    dataKey="value" 
                    position="right" 
                    formatter={(value: number) => {
                      const total = coreTaskReportData.reduce((acc, ct) => acc + ct.value, 0);
                      const percentage = ((value / (total || 1)) * 100).toFixed(0);
                      return `${formatDuration(value)} (${percentage}%)`;
                    }}
                    style={{ fontSize: '10px', fontWeight: 'bold', fill: '#64748b' }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Core SubTask Distribution Chart */}
        <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-xl font-bold mb-6">Uren per Kernsubtaak</h3>
          <div className="h-[500px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart 
                data={coreSubTaskReportData} 
                layout="vertical" 
                margin={{ left: 40, right: 40 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" axisLine={false} tickLine={false} hide />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  axisLine={false} 
                  tickLine={false} 
                  width={200}
                  tick={{ fontSize: 10, fontWeight: 'bold' }}
                />
                <Tooltip 
                  cursor={{ fill: '#f1f5f9' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                  formatter={(value: number) => [formatDuration(value), 'Duur']}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={15}>
                  {coreSubTaskReportData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                  <LabelList 
                    dataKey="value" 
                    position="right" 
                    formatter={(value: number) => {
                      const total = coreSubTaskReportData.reduce((acc, cst) => acc + cst.value, 0);
                      const percentage = ((value / (total || 1)) * 100).toFixed(0);
                      return `${formatDuration(value)} (${percentage}%)`;
                    }}
                    style={{ fontSize: '10px', fontWeight: 'bold', fill: '#64748b' }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}


