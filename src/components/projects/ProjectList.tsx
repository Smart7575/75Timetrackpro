import React, { useState, useEffect } from 'react';
import { 
  Briefcase, 
  Plus, 
  MoreVertical, 
  Trash2, 
  Edit2, 
  CheckCircle2, 
  Clock, 
  ChevronRight,
  FolderPlus,
  Tag,
  Circle,
  Layers
} from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType } from '../../firebase';
import { collection, query, where, onSnapshot, addDoc, setDoc, updateDoc, deleteDoc, doc, serverTimestamp, getDocs, limit } from 'firebase/firestore';
import { Project, Activity, ProjectStatus, ActivityType, ActivityStatus, TimeRegistration, CoreTask, CoreSubTask } from '../../types';
import { useData } from '../../contexts/DataContext';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

export default function ProjectList() {
  const { 
    projects: allProjects, 
    activities: allActivities, 
    coreTasks: allCoreTasks, 
    coreSubTasks: allCoreSubTasks,
    loading: dataLoading 
  } = useData();
  const [projects, setProjects] = useState<Project[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [coreTasks, setCoreTasks] = useState<CoreTask[]>([]);
  const [coreSubTasks, setCoreSubTasks] = useState<CoreSubTask[]>([]);
  const [registrations, setRegistrations] = useState<TimeRegistration[]>([]);
  const [isAddingProject, setIsAddingProject] = useState(false);
  const [editingProject, setEditingProject] = useState<string | null>(null);
  const [isAddingActivity, setIsAddingActivity] = useState<string | null>(null);
  const [editingActivity, setEditingActivity] = useState<string | null>(null);
  const [projectToDelete, setProjectToDelete] = useState<string | null>(null);
  const [newProject, setNewProject] = useState({ name: '', description: '', color: '#3b82f6', client: '', budgetHours: 0 });
  const [editProjectForm, setEditProjectForm] = useState({ name: '', description: '', color: '#3b82f6', client: '', budgetHours: 0 });
  const [newActivity, setNewActivity] = useState({ name: '', description: '', type: 'core' as ActivityType, coreSubTaskId: '' });
  const [editActivityForm, setEditActivityForm] = useState({ name: '', description: '', type: 'core' as ActivityType, coreSubTaskId: '', status: 'open' as ActivityStatus, estimatedDuration: 0 });

  useEffect(() => {
    setProjects(allProjects);
    setActivities(allActivities);
    setCoreTasks(allCoreTasks);
    setCoreSubTasks(allCoreSubTasks);
  }, [allProjects, allActivities, allCoreTasks, allCoreSubTasks]);

  useEffect(() => {
    if (!auth.currentUser) return;

    const regsQuery = query(
      collection(db, 'timeRegistrations'),
      where('ownerId', '==', auth.currentUser.uid)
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
  }, []);

  const formatDuration = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${h}u ${m}m`;
  };

  const getProjectTotal = (projectId: string) => {
    return registrations
      .filter(r => r.projectId === projectId)
      .reduce((acc, curr) => acc + curr.duration, 0);
  };

  const getActivityTotal = (activityId: string) => {
    return registrations
      .filter(r => r.activityId === activityId)
      .reduce((acc, curr) => acc + curr.duration, 0);
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!auth.currentUser) return;

    // Check for registrations first
    const regsQuery = query(
      collection(db, 'timeRegistrations'),
      where('projectId', '==', projectId),
      limit(1)
    );
    const regsSnap = await getDocs(regsQuery);

    if (!regsSnap.empty) {
      toast.error('Dit project kan niet worden verwijderd omdat er nog tijdregistraties aan gekoppeld zijn. Verwijder eerst de registraties.');
      return;
    }

    // Check for agenda events
    const agendaQuery = query(
      collection(db, 'agendaEvents'),
      where('projectId', '==', projectId),
      limit(1)
    );
    const agendaSnap = await getDocs(agendaQuery);

    if (!agendaSnap.empty) {
      toast.error('Dit project kan niet worden verwijderd omdat er nog afspraken in de agenda aan gekoppeld zijn.');
      return;
    }

    setProjectToDelete(projectId);
  };

  const confirmDeleteProject = async () => {
    if (!auth.currentUser || !projectToDelete) return;

    try {
      // Delete project
      await deleteDoc(doc(db, 'projects', projectToDelete));

      // Delete associated activities
      const projectActivities = activities.filter(t => t.projectId === projectToDelete);
      for (const activity of projectActivities) {
        await deleteDoc(doc(db, 'activities', activity.id));
      }

      toast.success('Project en bijbehorende activiteiten verwijderd');
      setProjectToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `projects/${projectToDelete}`);
    }
  };

  const handleAddProject = async () => {
    if (!auth.currentUser || !newProject.name) return;
    try {
      const projectRef = doc(collection(db, 'projects'));
      await setDoc(projectRef, {
        id: projectRef.id,
        ...newProject,
        ownerId: auth.currentUser.uid,
        status: 'active',
        createdAt: serverTimestamp()
      });
      setIsAddingProject(false);
      setNewProject({ name: '', description: '', color: '#3b82f6', client: '', budgetHours: 0 });
      toast.success('Project aangemaakt');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'projects');
    }
  };

  const handleUpdateProject = async (projectId: string) => {
    if (!auth.currentUser || !editProjectForm.name) return;
    try {
      await updateDoc(doc(db, 'projects', projectId), {
        ...editProjectForm
      });
      setEditingProject(null);
      toast.success('Project bijgewerkt');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `projects/${projectId}`);
    }
  };

  const startEditingProject = (project: Project) => {
    setEditingProject(project.id);
    setEditProjectForm({
      name: project.name,
      description: project.description || '',
      color: project.color,
      client: project.client || '',
      budgetHours: project.budgetHours || 0
    });
  };

  const handleAddActivity = async (projectId: string) => {
    if (!auth.currentUser || !newActivity.name) return;
    try {
      const activityRef = doc(collection(db, 'activities'));
      const coreSubTask = coreSubTasks.find(st => st.id === newActivity.coreSubTaskId);
      await setDoc(activityRef, {
        id: activityRef.id,
        ...newActivity,
        projectId,
        ownerId: auth.currentUser.uid,
        status: 'open',
        coreTaskId: coreSubTask?.coreTaskId || null,
        createdAt: serverTimestamp()
      });
      setIsAddingActivity(null);
      setNewActivity({ name: '', description: '', type: 'core', coreSubTaskId: '' });
      toast.success('Activiteit toegevoegd');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'activities');
    }
  };

  const handleUpdateActivity = async (activityId: string) => {
    if (!auth.currentUser || !editActivityForm.name) return;
    try {
      const coreSubTask = coreSubTasks.find(st => st.id === editActivityForm.coreSubTaskId);
      await updateDoc(doc(db, 'activities', activityId), {
        name: editActivityForm.name,
        description: editActivityForm.description,
        type: editActivityForm.type,
        coreSubTaskId: editActivityForm.coreSubTaskId,
        coreTaskId: coreSubTask?.coreTaskId || null,
        status: editActivityForm.status,
        estimatedDuration: editActivityForm.estimatedDuration
      });
      setEditingActivity(null);
      toast.success('Activiteit bijgewerkt');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `activities/${activityId}`);
    }
  };

  const startEditingActivity = (activity: Activity) => {
    setEditingActivity(activity.id);
    setEditActivityForm({ 
      name: activity.name, 
      description: activity.description || '',
      type: activity.type,
      coreSubTaskId: activity.coreSubTaskId || '',
      status: activity.status || 'open',
      estimatedDuration: activity.estimatedDuration || 0
    });
  };

  const toggleProjectStatus = async (project: Project) => {
    const nextStatus: ProjectStatus = project.status === 'active' ? 'paused' : project.status === 'paused' ? 'closed' : 'active';
    try {
      await updateDoc(doc(db, 'projects', project.id), { status: nextStatus });
      toast.info(`Project status gewijzigd naar ${nextStatus}`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `projects/${project.id}`);
    }
  };

  const deleteActivity = async (activityId: string) => {
    try {
      await deleteDoc(doc(db, 'activities', activityId));
      toast.error('Activiteit verwijderd');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `activities/${activityId}`);
    }
  };

  const getCoreTaskName = (subTaskId: string) => {
    const subTask = coreSubTasks.find(st => st.id === subTaskId);
    if (!subTask) return null;
    const coreTask = coreTasks.find(ct => ct.id === subTask.coreTaskId);
    return coreTask ? `${coreTask.name} > ${subTask.name}` : subTask.name;
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white">Projecten & Activiteiten</h2>
          <p className="text-slate-500 dark:text-slate-400">Beheer je projecten en definieer de bijbehorende activiteiten.</p>
        </div>
        <button 
          onClick={() => setIsAddingProject(true)}
          className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold transition-all shadow-lg shadow-blue-500/20"
        >
          <FolderPlus size={20} />
          Nieuw Project
        </button>
      </div>

      {/* Add Project Modal/Form */}
      {isAddingProject && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-xl animate-in fade-in zoom-in duration-200">
          <h3 className="text-xl font-bold mb-6">Nieuw Project Aanmaken</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div className="space-y-2">
              <label className="text-sm font-medium">Projectnaam</label>
              <input 
                type="text" 
                value={newProject.name}
                onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Bijv. Website Herontwerp"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Kleurcode</label>
              <input 
                type="color" 
                value={newProject.color}
                onChange={(e) => setNewProject({ ...newProject, color: e.target.value })}
                className="w-full h-12 p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Opdrachtgever</label>
              <input 
                type="text" 
                value={newProject.client}
                onChange={(e) => setNewProject({ ...newProject, client: e.target.value })}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Naam van de klant"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Urenbudget</label>
              <input 
                type="number" 
                value={newProject.budgetHours}
                onChange={(e) => setNewProject({ ...newProject, budgetHours: Number(e.target.value) })}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
          <div className="flex gap-4">
            <button 
              onClick={handleAddProject}
              className="px-8 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all"
            >
              Project Opslaan
            </button>
            <button 
              onClick={() => setIsAddingProject(false)}
              className="px-8 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
            >
              Annuleren
            </button>
          </div>
        </div>
      )}

      {/* Edit Project Modal */}
      {editingProject && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-2xl w-full shadow-2xl animate-in fade-in zoom-in duration-200">
            <h3 className="text-2xl font-bold mb-6">Project Wijzigen</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div className="space-y-2">
                <label className="text-sm font-medium">Projectnaam</label>
                <input 
                  type="text" 
                  value={editProjectForm.name}
                  onChange={(e) => setEditProjectForm({ ...editProjectForm, name: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Kleurcode</label>
                <input 
                  type="color" 
                  value={editProjectForm.color}
                  onChange={(e) => setEditProjectForm({ ...editProjectForm, color: e.target.value })}
                  className="w-full h-12 p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Opdrachtgever</label>
                <input 
                  type="text" 
                  value={editProjectForm.client}
                  onChange={(e) => setEditProjectForm({ ...editProjectForm, client: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Urenbudget</label>
                <input 
                  type="number" 
                  value={editProjectForm.budgetHours}
                  onChange={(e) => setEditProjectForm({ ...editProjectForm, budgetHours: Number(e.target.value) })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div className="flex gap-4">
              <button 
                onClick={() => handleUpdateProject(editingProject)}
                className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all"
              >
                Wijzigingen Opslaan
              </button>
              <button 
                onClick={() => setEditingProject(null)}
                className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                Annuleren
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {projectToDelete && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-md w-full shadow-2xl animate-in fade-in zoom-in duration-200">
            <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mx-auto mb-6">
              <Trash2 size={32} />
            </div>
            <h3 className="text-2xl font-bold mb-2 text-center">Project Verwijderen?</h3>
            <p className="text-slate-500 dark:text-slate-400 text-center mb-8">
              Weet je zeker dat je project <span className="font-bold text-slate-900 dark:text-white">"{projects.find(p => p.id === projectToDelete)?.name}"</span> wilt verwijderen? Dit kan niet ongedaan worden gemaakt.
            </p>
            <div className="flex gap-4">
              <button 
                onClick={confirmDeleteProject}
                className="flex-1 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all"
              >
                Ja, Verwijder
              </button>
              <button 
                onClick={() => setProjectToDelete(null)}
                className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                Annuleren
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Project Grid */}
      <div className="grid grid-cols-1 gap-8">
        {projects.map((project) => (
          <div key={project.id} className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-4 h-12 rounded-full" style={{ backgroundColor: project.color }}></div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">{project.name}</h3>
                  <div className="flex items-center gap-3 text-sm text-slate-500">
                    <span>{project.client || 'Interne afdeling'}</span>
                    <span className="w-1 h-1 bg-slate-300 rounded-full"></span>
                    <button 
                      onClick={() => toggleProjectStatus(project)}
                      className={cn(
                        "px-2 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider",
                        project.status === 'active' ? "bg-green-100 text-green-700" : project.status === 'paused' ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-700"
                      )}
                    >
                      {project.status}
                    </button>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-right">
                  <div className="text-sm font-medium text-slate-500">Totaal Geregistreerd</div>
                  <div className="font-bold text-blue-600">{formatDuration(getProjectTotal(project.id))}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm font-medium text-slate-500">Budget</div>
                  <div className="font-bold">{project.budgetHours || 0} uren</div>
                </div>
                <button 
                  onClick={() => startEditingProject(project)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all text-slate-400 hover:text-blue-600"
                >
                  <Edit2 size={20} />
                </button>
                <button 
                  onClick={() => handleDeleteProject(project.id)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all text-slate-400 hover:text-red-600"
                >
                  <Trash2 size={20} />
                </button>
              </div>
            </div>

            <div className="p-6 bg-slate-50/50 dark:bg-slate-800/20">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-sm font-bold text-slate-500 uppercase tracking-widest">Activiteiten</h4>
                <button 
                  onClick={() => setIsAddingActivity(project.id)}
                  className="text-sm font-bold text-blue-600 flex items-center gap-1 hover:underline"
                >
                  <Plus size={16} />
                  Activiteit Toevoegen
                </button>
              </div>

              {/* Add Activity Form */}
              {isAddingActivity === project.id && (
                <div className="mb-4 p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm animate-in slide-in-from-top-2 duration-200">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                    <input 
                      type="text" 
                      value={newActivity.name}
                      onChange={(e) => setNewActivity({ ...newActivity, name: e.target.value })}
                      className="md:col-span-2 p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                      placeholder="Activiteitnaam"
                    />
                    <select 
                      value={newActivity.type}
                      onChange={(e) => setNewActivity({ ...newActivity, type: e.target.value as ActivityType })}
                      className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none"
                    >
                      <option value="core">Kernactiviteit</option>
                      <option value="additional">Aanvullend</option>
                      <option value="non-productive">Niet-productief</option>
                    </select>
                    <div className="md:col-span-3">
                      <label className="text-xs font-medium text-slate-500 mb-1 block">Koppel aan Kernsubtaak (Optioneel)</label>
                      <select 
                        value={newActivity.coreSubTaskId}
                        onChange={(e) => setNewActivity({ ...newActivity, coreSubTaskId: e.target.value })}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none text-sm"
                      >
                        <option value="">Geen koppeling</option>
                        {coreTasks.map(ct => (
                          <optgroup key={ct.id} label={ct.name}>
                            {coreSubTasks.filter(st => st.coreTaskId === ct.id).map(st => (
                              <option key={st.id} value={st.id}>{st.name}</option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => handleAddActivity(project.id)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold"
                    >
                      Opslaan
                    </button>
                    <button 
                      onClick={() => setIsAddingActivity(null)}
                      className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-sm font-bold"
                    >
                      Annuleren
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {activities
                  .filter(t => t.projectId === project.id)
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((activity) => (
                  <div key={activity.id}>
                    {editingActivity === activity.id ? (
                      <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-blue-200 dark:border-blue-900 shadow-sm animate-in slide-in-from-top-1 duration-200">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-3">
                          <input 
                            type="text" 
                            value={editActivityForm.name}
                            onChange={(e) => setEditActivityForm({ ...editActivityForm, name: e.target.value })}
                            className="md:col-span-2 p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none text-sm"
                            placeholder="Activiteitnaam"
                          />
                          <select 
                            value={editActivityForm.type}
                            onChange={(e) => setEditActivityForm({ ...editActivityForm, type: e.target.value as ActivityType })}
                            className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none text-sm"
                          >
                            <option value="core">Kernactiviteit</option>
                            <option value="additional">Aanvullend</option>
                            <option value="non-productive">Niet-productief</option>
                          </select>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-3">
                            <textarea 
                              value={editActivityForm.description}
                              onChange={(e) => setEditActivityForm({ ...editActivityForm, description: e.target.value })}
                              className="md:col-span-3 p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none text-sm min-h-[60px]"
                              placeholder="Beschrijving (optioneel)"
                            />
                            <div className="flex flex-col gap-2">
                              <label className="text-xs font-medium text-slate-500">Status</label>
                              <select 
                                value={editActivityForm.status}
                                onChange={(e) => setEditActivityForm({ ...editActivityForm, status: e.target.value as ActivityStatus })}
                                className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none text-sm"
                              >
                                <option value="open">Open</option>
                                <option value="in-progress">In Uitvoering</option>
                                <option value="completed">Voltooid</option>
                              </select>
                            </div>
                            <div className="flex flex-col gap-2">
                              <label className="text-xs font-medium text-slate-500">Geschatte uren</label>
                              <input 
                                type="number" 
                                value={editActivityForm.estimatedDuration}
                                onChange={(e) => setEditActivityForm({ ...editActivityForm, estimatedDuration: Number(e.target.value) })}
                                className="p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none text-sm"
                              />
                            </div>
                            <div className="md:col-span-3">
                              <label className="text-xs font-medium text-slate-500 mb-1 block">Koppel aan Kernsubtaak (Optioneel)</label>
                              <select 
                                value={editActivityForm.coreSubTaskId}
                                onChange={(e) => setEditActivityForm({ ...editActivityForm, coreSubTaskId: e.target.value })}
                                className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none text-sm"
                              >
                                <option value="">Geen koppeling</option>
                                {coreTasks.map(ct => (
                                  <optgroup key={ct.id} label={ct.name}>
                                    {coreSubTasks.filter(st => st.coreTaskId === ct.id).map(st => (
                                      <option key={st.id} value={st.id}>{st.name}</option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button 
                            onClick={() => handleUpdateActivity(activity.id)}
                            className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold"
                          >
                            Bijwerken
                          </button>
                          <button 
                            onClick={() => setEditingActivity(null)}
                            className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-xs font-bold"
                          >
                            Annuleren
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 group">
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-2 h-2 rounded-full",
                            activity.type === 'core' ? "bg-green-500" : activity.type === 'additional' ? "bg-orange-500" : "bg-slate-400"
                          )}></div>
                          <div className="flex flex-col">
                            <div className="flex items-center gap-2">
                              <span className={cn(
                                "font-medium text-slate-700 dark:text-slate-200",
                                activity.status === 'completed' && "line-through text-slate-400"
                              )}>{activity.name}</span>
                              <span className="text-xs font-bold text-slate-400 uppercase tracking-tighter">{activity.type}</span>
                              <span className={cn(
                                "text-[10px] px-1.5 py-0.5 rounded-full font-bold uppercase",
                                activity.status === 'open' ? "bg-blue-100 text-blue-700" : activity.status === 'in-progress' ? "bg-orange-100 text-orange-700" : "bg-green-100 text-green-700"
                              )}>{activity.status}</span>
                              <span className="text-xs font-medium text-blue-500 ml-2">{formatDuration(getActivityTotal(activity.id))}</span>
                              {activity.estimatedDuration > 0 && (
                                <span className="text-[10px] text-slate-400">/ {activity.estimatedDuration}u</span>
                              )}
                            </div>
                            {activity.coreSubTaskId && (
                              <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5">
                                <Layers size={10} />
                                <span>{getCoreTaskName(activity.coreSubTaskId)}</span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 transition-all">
                          <button 
                            onClick={() => startEditingActivity(activity)}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-blue-600"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button 
                            onClick={() => deleteActivity(activity.id)}
                            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-red-600"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {activities.filter(t => t.projectId === project.id).length === 0 && (
                  <div className="text-center py-4 text-sm text-slate-400 italic">Nog geen activiteiten toegevoegd aan dit project.</div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
