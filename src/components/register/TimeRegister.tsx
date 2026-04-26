import React, { useState, useEffect } from 'react';
import { 
  Clock, 
  Search, 
  Filter, 
  Download, 
  MoreVertical, 
  Trash2, 
  Edit2, 
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Plus
} from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType } from '../../firebase';
import { collection, query, where, orderBy, onSnapshot, deleteDoc, doc, updateDoc, addDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { TimeRegistration, Project, Activity, ActivityType } from '../../types';
import { useData } from '../../contexts/DataContext';
import { cn } from '../../lib/utils';
import { format, startOfMonth, endOfMonth, subMonths, addMonths, isSameMonth } from 'date-fns';
import { nl } from 'date-fns/locale';
import { toast } from 'sonner';

export default function TimeRegister() {
  const { projects: allProjects, activities: allActivities, coreSubTasks, loading: dataLoading } = useData();
  const [registrations, setRegistrations] = useState<TimeRegistration[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [searchTerm, setSearchTerm] = useState('');
  const [filterProject, setFilterProject] = useState('');
  const [filterType, setFilterType] = useState<ActivityType | ''>('');
  const [filterMode, setFilterMode] = useState<'month' | 'today'>('month');
  const [isAddingManual, setIsAddingManual] = useState(false);
  const [editingReg, setEditingReg] = useState<TimeRegistration | null>(null);
  const [newReg, setNewReg] = useState({ 
    projectId: '', 
    activityId: '', 
    date: format(new Date(), 'yyyy-MM-dd'), 
    startTime: '09:00',
    endTime: '10:00',
    duration: 3600, 
    notes: '',
    classification: 'core' as ActivityType
  });

  useEffect(() => {
    if (!auth.currentUser) return;

    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);
    const todayStr = format(new Date(), 'yyyy-MM-dd');

    const regsQuery = filterMode === 'today'
      ? query(
          collection(db, 'timeRegistrations'),
          where('ownerId', '==', auth.currentUser.uid),
          where('date', '>=', todayStr),
          where('date', '<=', todayStr + 'T23:59:59.999Z'),
          orderBy('date', 'desc')
        )
      : query(
          collection(db, 'timeRegistrations'),
          where('ownerId', '==', auth.currentUser.uid),
          where('date', '>=', format(start, 'yyyy-MM-dd')),
          where('date', '<=', format(end, 'yyyy-MM-dd') + 'T23:59:59.999Z'),
          orderBy('date', 'desc')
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

    return () => {
      regsUnsub();
    };
  }, [currentMonth, filterMode]);

  useEffect(() => {
    setProjects(allProjects);
    setActivities(allActivities);
  }, [allProjects, allActivities]);

  useEffect(() => {
    if (!auth.currentUser) return;
  }, []);

  const getCoreSubTaskName = (subTaskId: string) => {
    const subTask = coreSubTasks.find(st => st.id === subTaskId);
    return subTask?.name || 'Onbekende subtaak';
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'timeRegistrations', id));
      toast.error('Registratie verwijderd');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `timeRegistrations/${id}`);
    }
  };

  const handleAddManual = async () => {
    if (!auth.currentUser || !newReg.projectId || !newReg.activityId) return;
    try {
      const activity = activities.find(a => a.id === newReg.activityId);
      const regRef = doc(collection(db, 'timeRegistrations'));
      await setDoc(regRef, {
        id: regRef.id,
        ...newReg,
        classification: activity?.type || newReg.classification,
        coreSubTaskId: activity?.coreSubTaskId || null,
        coreTaskId: activity?.coreTaskId || null,
        ownerId: auth.currentUser.uid,
        type: 'manual',
        createdAt: serverTimestamp()
      });
      setIsAddingManual(false);
      setNewReg({ 
        projectId: '', 
        activityId: '', 
        date: format(new Date(), 'yyyy-MM-dd'), 
        startTime: '09:00',
        endTime: '10:00',
        duration: 3600, 
        notes: '', 
        classification: 'core' 
      });
      toast.success('Handmatige registratie toegevoegd');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'timeRegistrations');
    }
  };

  const handleUpdate = async () => {
    if (!editingReg || !auth.currentUser) return;
    try {
      const activity = activities.find(a => a.id === editingReg.activityId);
      
      // Ensure duration is updated if start/end times changed
      const sTime = formatTimeDisplay(editingReg.startTime || getInitialTime(editingReg, 'start'));
      const eTime = formatTimeDisplay(editingReg.endTime || getInitialTime(editingReg, 'end'));
      let finalDuration = editingReg.duration;

      if (sTime && eTime) {
        const [sH, sM] = sTime.split(':').map(Number);
        const [eH, eM] = eTime.split(':').map(Number);
        const startTotal = sH * 3600 + sM * 60;
        const endTotal = eH * 3600 + eM * 60;
        finalDuration = endTotal - startTotal;
        if (finalDuration < 0) finalDuration += 24 * 3600; // Handle overnight
      }

      await updateDoc(doc(db, 'timeRegistrations', editingReg.id), {
        ...editingReg,
        startTime: sTime,
        endTime: eTime,
        duration: finalDuration,
        classification: activity?.type || editingReg.classification,
        coreSubTaskId: activity?.coreSubTaskId || null,
        coreTaskId: activity?.coreTaskId || null
      });
      setEditingReg(null);
      toast.success('Registratie bijgewerkt');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `timeRegistrations/${editingReg.id}`);
    }
  };

  const calculateDuration = (start: string, end: string) => {
    const [sH, sM] = start.split(':').map(Number);
    const [eH, eM] = end.split(':').map(Number);
    const startTotal = sH * 3600 + sM * 60;
    const endTotal = eH * 3600 + eM * 60;
    let diff = endTotal - startTotal;
    if (diff < 0) diff += 24 * 3600;
    return diff;
  };

  const getInitialTime = (reg: TimeRegistration, type: 'start' | 'end') => {
    const val = type === 'start' ? reg.startTime : reg.endTime;
    if (val) return formatTimeDisplay(val);
    
    // Fallback if missing: use 09:00 as start or calculate based on duration
    if (type === 'start') return '09:00';
    
    const start = '09:00';
    const [sH, sM] = start.split(':').map(Number);
    const totalSeconds = sH * 3600 + sM * 60 + reg.duration;
    const eH = Math.floor((totalSeconds / 3600) % 24);
    const eM = Math.floor((totalSeconds % 3600) / 60);
    return `${eH.toString().padStart(2, '0')}:${eM.toString().padStart(2, '0')}`;
  };

  const formatTimeDisplay = (timeStr?: string) => {
    if (!timeStr) return '';
    if (timeStr.includes('T')) {
      return format(new Date(timeStr), 'HH:mm');
    }
    return timeStr;
  };

  const filteredRegistrations = registrations
    .filter(reg => {
      const matchesSearch = reg.notes?.toLowerCase().includes(searchTerm.toLowerCase()) || 
                           activities.find(a => a.id === reg.activityId)?.name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesProject = !filterProject || reg.projectId === filterProject;
      const matchesType = !filterType || reg.classification === filterType;
      return matchesSearch && matchesProject && matchesType;
    })
    .sort((a, b) => {
      // Primary: Date descending (newest day first)
      const dayA = format(new Date(a.date), 'yyyy-MM-dd');
      const dayB = format(new Date(b.date), 'yyyy-MM-dd');
      
      if (dayB !== dayA) return dayB.localeCompare(dayA);
      
      // Secondary: Time ascending (earliest first)
      // We use startTime if available, otherwise we use the time from the date field if it's an ISO string
      const getTimeValue = (reg: TimeRegistration) => {
        if (reg.startTime) {
          return reg.startTime.includes('T') ? format(new Date(reg.startTime), 'HH:mm') : reg.startTime;
        }
        if (reg.date.includes('T')) {
          return format(new Date(reg.date), 'HH:mm');
        }
        return '00:00';
      };

      const timeA = getTimeValue(a);
      const timeB = getTimeValue(b);
      
      if (timeA !== timeB) return timeA.localeCompare(timeB);

      // Tertiary: Full timestamp ascending (as final fallback)
      return new Date(a.date).getTime() - new Date(b.date).getTime();
    });

  const formatDuration = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    return `${hrs}u ${mins}m`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white">Tijdregister</h2>
          <p className="text-slate-500 dark:text-slate-400">Overzicht van al je gewerkte uren en activiteiten.</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={() => setIsAddingManual(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all"
          >
            <Plus size={20} />
            Handmatig Toevoegen
          </button>
          <button className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all">
            <Download size={20} />
            Exporteren
          </button>
        </div>
      </div>

      {/* Filters & Navigation */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button 
                onClick={() => setFilterMode('month')}
                className={cn(
                  "px-4 py-1.5 text-xs font-bold rounded-lg transition-all",
                  filterMode === 'month' 
                    ? "bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm" 
                    : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                )}
              >
                Maand
              </button>
              <button 
                onClick={() => setFilterMode('today')}
                className={cn(
                  "px-4 py-1.5 text-xs font-bold rounded-lg transition-all",
                  filterMode === 'today' 
                    ? "bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm" 
                    : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                )}
              >
                Vandaag
              </button>
            </div>

            {filterMode === 'month' && (
              <div className="flex items-center gap-4 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button 
                  onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                  className="p-2 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-all"
                >
                  <ChevronLeft size={20} />
                </button>
                <div className="px-4 font-bold text-slate-700 dark:text-slate-200 min-w-[140px] text-center">
                  {format(currentMonth, 'MMMM yyyy', { locale: nl })}
                </div>
                <button 
                  onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                  className="p-2 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-all"
                >
                  <ChevronRight size={20} />
                </button>
              </div>
            )}

            {filterMode === 'today' && (
              <div className="px-4 py-2 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-xl font-bold text-sm">
                {format(new Date(), 'EEEE d MMMM yyyy', { locale: nl })}
              </div>
            )}
          </div>

          <div className="flex flex-1 items-center gap-4 w-full md:w-auto">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text" 
                placeholder="Zoeken in notities of activiteiten..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <select 
              value={filterProject}
              onChange={(e) => setFilterProject(e.target.value)}
              className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Alle Projecten</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select 
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as ActivityType | '')}
              className="px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Alle Types</option>
              <option value="core">Kerntaken</option>
              <option value="additional">Aanvullend</option>
              <option value="non-productive">Niet-productief</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-xs font-bold text-slate-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800">
                <th className="px-4 py-3">Datum</th>
                <th className="px-4 py-3">Tijd</th>
                <th className="px-4 py-3">Project / Activiteit</th>
                <th className="px-4 py-3">Classificatie</th>
                <th className="px-4 py-3">Duur</th>
                <th className="px-4 py-3">Notities</th>
                <th className="px-4 py-3 text-right">Acties</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
              {filteredRegistrations.map((reg) => {
                const project = projects.find(p => p.id === reg.projectId);
                const activity = activities.find(a => a.id === reg.activityId);
                const currentClassification = activity?.type || reg.classification;
                return (
                  <tr key={reg.id} className="group hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all">
                    <td className="px-4 py-4 text-sm font-medium text-slate-600 dark:text-slate-400">
                      {format(new Date(reg.date), 'dd MMM yyyy', { locale: nl })}
                    </td>
                    <td className="px-4 py-4 text-sm font-mono text-slate-500">
                      {reg.startTime && reg.endTime ? `${formatTimeDisplay(reg.startTime)} - ${formatTimeDisplay(reg.endTime)}` : '-'}
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-bold text-slate-900 dark:text-white">{project?.name || 'Onbekend'}</div>
                      <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                        {activity?.name || 'Onbekende activiteit'}
                        {activity?.coreSubTaskId && (
                          <span className="ml-2 text-sm text-slate-500 dark:text-yellow-400 italic font-medium">
                            ({getCoreSubTaskName(activity.coreSubTaskId)})
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className={cn(
                        "px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                        currentClassification === 'core' ? "bg-green-100 text-green-700" : currentClassification === 'additional' ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-700"
                      )}>
                        {currentClassification}
                      </span>
                    </td>
                    <td className="px-4 py-4 font-mono font-bold text-slate-900 dark:text-white">
                      {formatDuration(reg.duration)}
                    </td>
                    <td className="px-4 py-4 text-sm text-slate-500 dark:text-white max-w-xs truncate">
                      {reg.notes || '-'}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex items-center justify-end gap-2 transition-all">
                        <button 
                          onClick={() => setEditingReg(reg)}
                          className="p-2 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-400 hover:text-blue-600"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button 
                          onClick={() => handleDelete(reg.id)}
                          className="p-2 hover:bg-white dark:hover:bg-slate-700 rounded-lg text-slate-400 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredRegistrations.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-slate-500 italic">
                    Geen registraties gevonden voor deze periode.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Add Modal */}
      {isAddingManual && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-lg w-full shadow-2xl animate-in fade-in zoom-in duration-200">
            <h3 className="text-2xl font-bold mb-6">Handmatige Tijdregistratie</h3>
            <div className="space-y-4 mb-8">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Datum</label>
                  <input 
                    type="date" 
                    value={newReg.date}
                    onChange={(e) => setNewReg({ ...newReg, date: e.target.value })}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Begintijd</label>
                  <input 
                    type="time" 
                    value={newReg.startTime}
                    onChange={(e) => {
                      const start = e.target.value;
                      setNewReg({ 
                        ...newReg, 
                        startTime: start,
                        duration: calculateDuration(start, newReg.endTime)
                      });
                    }}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Eindtijd</label>
                  <input 
                    type="time" 
                    value={newReg.endTime}
                    onChange={(e) => {
                      const end = e.target.value;
                      setNewReg({ 
                        ...newReg, 
                        endTime: end,
                        duration: calculateDuration(newReg.startTime, end)
                      });
                    }}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
              </div>
              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl text-center">
                <span className="text-sm font-medium text-blue-700 dark:text-blue-300">
                  Berekende duur: {Math.floor(newReg.duration / 3600)}u {Math.floor((newReg.duration % 3600) / 60)}m
                </span>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Project</label>
                <select 
                  value={newReg.projectId}
                  onChange={(e) => setNewReg({ ...newReg, projectId: e.target.value, activityId: '', classification: 'core' })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                >
                  <option value="">Selecteer Project</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Activiteit</label>
                <select 
                  value={newReg.activityId}
                  onChange={(e) => {
                    const activityId = e.target.value;
                    const activity = activities.find(a => a.id === activityId);
                    setNewReg({ 
                      ...newReg, 
                      activityId,
                      classification: activity?.type || 'core'
                    });
                  }}
                  disabled={!newReg.projectId}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none disabled:opacity-50"
                >
                  <option value="">Selecteer Activiteit</option>
                  {activities
                    .filter(a => a.projectId === newReg.projectId)
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Notities</label>
                <textarea 
                  value={newReg.notes}
                  onChange={(e) => setNewReg({ ...newReg, notes: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none h-24 resize-none"
                  placeholder="Wat heb je gedaan?"
                />
              </div>
            </div>
            <div className="flex gap-4">
              <button 
                onClick={handleAddManual}
                className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all"
              >
                Opslaan
              </button>
              <button 
                onClick={() => setIsAddingManual(false)}
                className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                Annuleren
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingReg && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-lg w-full shadow-2xl animate-in fade-in zoom-in duration-200">
            <h3 className="text-2xl font-bold mb-6">Registratie Wijzigen</h3>
            <div className="space-y-4 mb-8">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Datum</label>
                  <input 
                    type="date" 
                    value={format(new Date(editingReg.date), 'yyyy-MM-dd')}
                    onChange={(e) => setEditingReg({ ...editingReg, date: new Date(e.target.value).toISOString() })}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Begintijd</label>
                  <input 
                    type="time" 
                    value={formatTimeDisplay(editingReg.startTime) || getInitialTime(editingReg, 'start')}
                    onChange={(e) => {
                      const start = e.target.value;
                      const end = formatTimeDisplay(editingReg.endTime) || getInitialTime(editingReg, 'end');
                      setEditingReg({ 
                        ...editingReg, 
                        startTime: start,
                        duration: calculateDuration(start, end)
                      });
                    }}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Eindtijd</label>
                  <input 
                    type="time" 
                    value={formatTimeDisplay(editingReg.endTime) || getInitialTime(editingReg, 'end')}
                    onChange={(e) => {
                      const end = e.target.value;
                      const start = formatTimeDisplay(editingReg.startTime) || getInitialTime(editingReg, 'start');
                      setEditingReg({ 
                        ...editingReg, 
                        endTime: end,
                        duration: calculateDuration(start, end)
                      });
                    }}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
              </div>
              <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl text-center">
                <span className="text-sm font-medium text-blue-700 dark:text-blue-300">
                  Berekende duur: {Math.floor(editingReg.duration / 3600)}u {Math.floor((editingReg.duration % 3600) / 60)}m
                </span>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Project</label>
                <select 
                  value={editingReg.projectId}
                  onChange={(e) => setEditingReg({ ...editingReg, projectId: e.target.value, activityId: '' })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                >
                  <option value="">Selecteer Project</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Activiteit</label>
                <select 
                  value={editingReg.activityId}
                  onChange={(e) => setEditingReg({ ...editingReg, activityId: e.target.value })}
                  disabled={!editingReg.projectId}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none disabled:opacity-50"
                >
                  <option value="">Selecteer Activiteit</option>
                  {activities
                    .filter(a => a.projectId === editingReg.projectId)
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Notities</label>
                <textarea 
                  value={editingReg.notes || ''}
                  onChange={(e) => setEditingReg({ ...editingReg, notes: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none h-24 resize-none"
                  placeholder="Wat heb je gedaan?"
                />
              </div>
            </div>
            <div className="flex gap-4">
              <button 
                onClick={handleUpdate}
                className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all"
              >
                Bijwerken
              </button>
              <button 
                onClick={() => setEditingReg(null)}
                className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                Annuleren
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
