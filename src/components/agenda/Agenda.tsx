import React, { useState, useEffect } from 'react';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Clock, 
  CheckCircle2, 
  XCircle,
  MoreVertical,
  CalendarDays,
  CalendarRange
} from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType } from '../../firebase';
import { collection, query, where, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { AgendaEvent, Project, Activity } from '../../types';
import { useData } from '../../contexts/DataContext';
import { cn } from '../../lib/utils';
import { 
  format, 
  startOfWeek, 
  endOfWeek, 
  addDays, 
  isSameDay, 
  addWeeks, 
  subWeeks, 
  eachDayOfInterval,
  parseISO,
  isPast,
  startOfDay,
  endOfDay
} from 'date-fns';
import { nl } from 'date-fns/locale';
import { toast } from 'sonner';

export default function Agenda() {
  const { projects: allProjects, activities: allActivities, loading: dataLoading } = useData();
  const [events, setEvents] = useState<AgendaEvent[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [viewMode, setViewMode] = useState<'week' | 'day'>('week');
  const [currentDate, setCurrentDate] = useState(startOfDay(new Date()));
  const [isAddingEvent, setIsAddingEvent] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [newEvent, setNewEvent] = useState({ 
    title: '', 
    description: '', 
    notes: '',
    startTime: '09:00', 
    endTime: '10:00', 
    projectId: '', 
    activityId: '' 
  });

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
  const days = viewMode === 'week' 
    ? eachDayOfInterval({ start: weekStart, end: weekEnd })
    : [currentDate];

  useEffect(() => {
    if (!auth.currentUser) return;

    const start = viewMode === 'week' ? weekStart : startOfDay(currentDate);
    const end = viewMode === 'week' ? weekEnd : endOfDay(currentDate);

    const eventsQuery = query(
      collection(db, 'agendaEvents'),
      where('ownerId', '==', auth.currentUser.uid),
      where('date', '>=', start.toISOString()),
      where('date', '<=', end.toISOString())
    );

    const eventsUnsub = onSnapshot(eventsQuery, (snap) => {
      setEvents(snap.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          activityId: data.activityId || data.taskId 
        } as AgendaEvent;
      }));
    });

    return () => {
      eventsUnsub();
    };
  }, [currentDate, viewMode]);

  useEffect(() => {
    setProjects(allProjects);
    setActivities(allActivities);
  }, [allProjects, allActivities]);

  useEffect(() => {
    if (!auth.currentUser) return;
  }, []);

  const handleAddEvent = async () => {
    if (!auth.currentUser || !selectedDate || !newEvent.title) return;
    try {
      const eventDate = format(selectedDate, 'yyyy-MM-dd');
      const eventRef = doc(collection(db, 'agendaEvents'));
      await setDoc(eventRef, {
        id: eventRef.id,
        ...newEvent,
        ownerId: auth.currentUser.uid,
        date: selectedDate.toISOString(),
        startTime: `${eventDate}T${newEvent.startTime}:00`,
        endTime: `${eventDate}T${newEvent.endTime}:00`,
        isConfirmed: false,
        createdAt: serverTimestamp()
      });
      setIsAddingEvent(false);
      setNewEvent({ title: '', description: '', notes: '', startTime: '09:00', endTime: '10:00', projectId: '', activityId: '' });
      toast.success('Afspraak ingepland');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'agendaEvents');
    }
  };

  const confirmAsRegistration = async (event: AgendaEvent) => {
    if (!auth.currentUser || !event.projectId || !event.activityId) {
      toast.error('Koppel eerst een project en activiteit aan deze afspraak.');
      return;
    }

    try {
      const start = new Date(event.startTime);
      const end = new Date(event.endTime);
      const duration = (end.getTime() - start.getTime()) / 1000;
      const activity = activities.find(a => a.id === event.activityId);
      if (!activity) {
        toast.error('Activiteit niet gevonden. Controleer of de activiteit nog bestaat.');
        return;
      }

      const regRef = doc(collection(db, 'timeRegistrations'));
      await setDoc(regRef, {
        id: regRef.id,
        ownerId: auth.currentUser.uid,
        projectId: event.projectId,
        activityId: event.activityId,
        coreSubTaskId: activity.coreSubTaskId || null,
        coreTaskId: activity.coreTaskId || null,
        date: event.date,
        startTime: event.startTime,
        endTime: event.endTime,
        duration,
        classification: activity.type,
        notes: event.notes || `Bevestigd vanuit agenda: ${event.title}`,
        type: 'agenda',
        createdAt: serverTimestamp()
      });

      await updateDoc(doc(db, 'agendaEvents', event.id), { isConfirmed: true });
      toast.success('Tijdregistratie bevestigd');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'timeRegistrations');
    }
  };

  const deleteEvent = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'agendaEvents', id));
      toast.error('Afspraak verwijderd');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `agendaEvents/${id}`);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white">
            {viewMode === 'week' ? 'Weekagenda' : 'Dagagenda'}
          </h2>
          <p className="text-slate-500 dark:text-slate-400">Plan je werk en zet afspraken om in tijdregistraties.</p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button 
              onClick={() => setViewMode('day')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-bold transition-all",
                viewMode === 'day' ? "bg-white dark:bg-slate-700 text-blue-600 shadow-sm" : "text-slate-500"
              )}
            >
              Dag
            </button>
            <button 
              onClick={() => setViewMode('week')}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-bold transition-all",
                viewMode === 'week' ? "bg-white dark:bg-slate-700 text-blue-600 shadow-sm" : "text-slate-500"
              )}
            >
              Week
            </button>
          </div>
          <div className="flex items-center gap-4 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <button 
              onClick={() => setCurrentDate(viewMode === 'week' ? subWeeks(currentDate, 1) : addDays(currentDate, -1))}
              className="p-2 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-all"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="px-4 font-bold text-slate-700 dark:text-slate-200 min-w-[200px] text-center">
              {viewMode === 'week' ? (
                `${format(weekStart, 'd MMM', { locale: nl })} - ${format(weekEnd, 'd MMM yyyy', { locale: nl })}`
              ) : (
                format(currentDate, 'EEEE d MMMM yyyy', { locale: nl })
              )}
            </div>
            <button 
              onClick={() => setCurrentDate(viewMode === 'week' ? addWeeks(currentDate, 1) : addDays(currentDate, 1))}
              className="p-2 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-all"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>
      </div>

      {/* Week/Day Grid */}
      <div className={cn(
        "grid gap-4",
        viewMode === 'week' ? "grid-cols-1 md:grid-cols-7" : "grid-cols-1 max-w-2xl mx-auto"
      )}>
        {days.map((day) => {
          const dayEvents = events
            .filter(e => isSameDay(new Date(e.date), day))
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
          
          return (
            <div key={day.toString()} className={cn(
              "bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 flex flex-col shadow-sm",
              viewMode === 'week' ? "min-h-[400px]" : "min-h-[600px]"
            )}>
              <div className={cn(
                "p-4 border-b border-slate-100 dark:border-slate-800 text-center",
                isSameDay(day, new Date()) && "bg-blue-50 dark:bg-blue-900/20 rounded-t-3xl"
              )}>
                <div className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-1">
                  {format(day, 'EEE', { locale: nl })}
                </div>
                <div className={cn(
                  "text-xl font-bold",
                  isSameDay(day, new Date()) ? "text-blue-600 dark:text-blue-400" : "text-slate-900 dark:text-white"
                )}>
                  {format(day, 'd')}
                </div>
              </div>

              <div className="flex-1 p-2 space-y-2 overflow-y-auto">
                {dayEvents.map((event) => {
                  const project = projects.find(p => p.id === event.projectId);
                  return (
                    <div 
                      key={event.id} 
                      className={cn(
                        "p-3 rounded-2xl border transition-all group relative",
                        event.isConfirmed 
                          ? "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-800 opacity-60" 
                          : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md"
                      )}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold text-slate-400">
                          {format(new Date(event.startTime), 'HH:mm')} - {format(new Date(event.endTime), 'HH:mm')}
                        </span>
                        {!event.isConfirmed && (
                          <button 
                            onClick={() => deleteEvent(event.id)}
                            className="p-1 hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-300 hover:text-red-600 rounded opacity-0 group-hover:opacity-100 transition-all"
                          >
                            <XCircle size={14} />
                          </button>
                        )}
                      </div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white mb-1 truncate flex items-center gap-1.5">
                        {event.title}
                        {event.isConfirmed && (
                          <CheckCircle2 size={14} className="text-green-600 shrink-0" />
                        )}
                      </div>
                      {project && (
                        <div className="flex items-center gap-1.5 mb-2">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: project.color }}></div>
                          <span className="text-[10px] font-medium text-slate-500 truncate">{project.name}</span>
                        </div>
                      )}
                      
                      {!event.isConfirmed && isPast(new Date(event.endTime)) && (
                        <button 
                          onClick={() => confirmAsRegistration(event)}
                          className="w-full mt-2 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold rounded-lg flex items-center justify-center gap-1 transition-all"
                        >
                          <CheckCircle2 size={12} />
                          Bevestigen
                        </button>
                      )}
                    </div>
                  );
                })}
                <button 
                  onClick={() => {
                    setSelectedDate(day);
                    setIsAddingEvent(true);
                  }}
                  className="w-full py-3 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-2xl text-slate-300 hover:text-blue-500 hover:border-blue-200 dark:hover:border-blue-900 transition-all flex items-center justify-center"
                >
                  <Plus size={20} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Event Modal */}
      {isAddingEvent && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-lg w-full shadow-2xl animate-in fade-in zoom-in duration-200">
            <h3 className="text-2xl font-bold mb-6">Nieuwe Afspraak Plannen</h3>
            <div className="space-y-4 mb-8">
              <div className="space-y-2">
                <label className="text-sm font-medium">Titel</label>
                <input 
                  type="text" 
                  value={newEvent.title}
                  onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Bijv. Projectoverleg"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Begintijd</label>
                  <input 
                    type="time" 
                    value={newEvent.startTime}
                    onChange={(e) => setNewEvent({ ...newEvent, startTime: e.target.value })}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Eindtijd</label>
                  <input 
                    type="time" 
                    value={newEvent.endTime}
                    onChange={(e) => setNewEvent({ ...newEvent, endTime: e.target.value })}
                    className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Project</label>
                <select 
                  value={newEvent.projectId}
                  onChange={(e) => setNewEvent({ ...newEvent, projectId: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                >
                  <option value="">Selecteer Project</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Activiteit</label>
                <select 
                  value={newEvent.activityId}
                  onChange={(e) => setNewEvent({ ...newEvent, activityId: e.target.value })}
                  disabled={!newEvent.projectId}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none disabled:opacity-50"
                >
                  <option value="">Selecteer Activiteit</option>
                  {activities
                    .filter(a => a.projectId === newEvent.projectId)
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Notitie</label>
                <textarea 
                  value={newEvent.notes}
                  onChange={(e) => setNewEvent({ ...newEvent, notes: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px]"
                  placeholder="Voeg een notitie toe..."
                />
              </div>
            </div>
            <div className="flex gap-4">
              <button 
                onClick={handleAddEvent}
                className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all"
              >
                Inplannen
              </button>
              <button 
                onClick={() => setIsAddingEvent(false)}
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
