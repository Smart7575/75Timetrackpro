import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Trash2, 
  Edit2, 
  Layers,
  ChevronRight,
  ChevronDown,
  Palette,
  Layout
} from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType } from '../../firebase';
import { collection, query, where, onSnapshot, setDoc, updateDoc, deleteDoc, doc, serverTimestamp, getDocs, limit } from 'firebase/firestore';
import { CoreTask, CoreSubTask } from '../../types';
import { useData } from '../../contexts/DataContext';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

export default function CoreTaskManagement() {
  const { coreTasks: allCoreTasks, coreSubTasks: allCoreSubTasks, loading: dataLoading } = useData();
  const [coreTasks, setCoreTasks] = useState<CoreTask[]>([]);
  const [coreSubTasks, setCoreSubTasks] = useState<CoreSubTask[]>([]);
  const [isAddingCoreTask, setIsAddingCoreTask] = useState(false);
  const [editingCoreTask, setEditingCoreTask] = useState<string | null>(null);
  const [isAddingSubTask, setIsAddingSubTask] = useState<string | null>(null);
  const [editingSubTask, setEditingSubTask] = useState<string | null>(null);
  
  const [newCoreTask, setNewCoreTask] = useState({ name: '', description: '', color: '#3b82f6' });
  const [editCoreTaskForm, setEditCoreTaskForm] = useState({ name: '', description: '', color: '#3b82f6' });
  const [newSubTask, setNewSubTask] = useState({ name: '', description: '' });
  const [editSubTaskForm, setEditSubTaskForm] = useState({ name: '', description: '', coreTaskId: '' });

  const [expandedTasks, setExpandedTasks] = useState<Set<string>>(new Set());

  useEffect(() => {
    setCoreTasks(allCoreTasks);
    setCoreSubTasks(allCoreSubTasks);
  }, [allCoreTasks, allCoreSubTasks]);

  useEffect(() => {
    if (!auth.currentUser) return;
  }, []);

  const toggleExpand = (taskId: string) => {
    const next = new Set(expandedTasks);
    if (next.has(taskId)) next.delete(taskId);
    else next.add(taskId);
    setExpandedTasks(next);
  };

  const handleAddCoreTask = async () => {
    if (!auth.currentUser || !newCoreTask.name) return;
    try {
      const docRef = doc(collection(db, 'coreTasks'));
      await setDoc(docRef, {
        id: docRef.id,
        ...newCoreTask,
        ownerId: auth.currentUser.uid,
        createdAt: serverTimestamp()
      });
      setIsAddingCoreTask(false);
      setNewCoreTask({ name: '', description: '', color: '#3b82f6' });
      toast.success('Kerntaak aangemaakt');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'coreTasks');
    }
  };

  const handleUpdateCoreTask = async (id: string) => {
    if (!auth.currentUser || !editCoreTaskForm.name) return;
    try {
      await updateDoc(doc(db, 'coreTasks', id), { ...editCoreTaskForm });
      setEditingCoreTask(null);
      toast.success('Kerntaak bijgewerkt');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `coreTasks/${id}`);
    }
  };

  const handleDeleteCoreTask = async (id: string) => {
    if (!auth.currentUser) return;
    
    // Check for subtasks
    const subTasksQuery = query(
      collection(db, 'coreSubTasks'),
      where('coreTaskId', '==', id),
      limit(1)
    );
    const snap = await getDocs(subTasksQuery);
    if (!snap.empty) {
      toast.error('Verwijder eerst alle kernsubtaken van deze kerntaak.');
      return;
    }

    try {
      await deleteDoc(doc(db, 'coreTasks', id));
      toast.success('Kerntaak verwijderd');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `coreTasks/${id}`);
    }
  };

  const handleAddSubTask = async (coreTaskId: string) => {
    if (!auth.currentUser || !newSubTask.name) return;
    try {
      const docRef = doc(collection(db, 'coreSubTasks'));
      await setDoc(docRef, {
        id: docRef.id,
        ...newSubTask,
        coreTaskId,
        ownerId: auth.currentUser.uid,
        createdAt: serverTimestamp()
      });
      setNewSubTask({ name: '', description: '' });
      toast.success('Kernsubtaak toegevoegd');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'coreSubTasks');
    }
  };

  const handleUpdateSubTask = async (id: string) => {
    if (!auth.currentUser || !editSubTaskForm.name) return;
    try {
      await updateDoc(doc(db, 'coreSubTasks', id), { ...editSubTaskForm });
      setEditingSubTask(null);
      toast.success('Kernsubtaak bijgewerkt');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `coreSubTasks/${id}`);
    }
  };

  const handleDeleteSubTask = async (id: string) => {
    if (!auth.currentUser) return;

    // Check for activities linked to this subtask
    const activitiesQuery = query(
      collection(db, 'activities'),
      where('coreSubTaskId', '==', id),
      limit(1)
    );
    const snap = await getDocs(activitiesQuery);
    if (!snap.empty) {
      toast.error('Deze kernsubtaak is nog gekoppeld aan activiteiten. Ontkoppel deze eerst.');
      return;
    }

    try {
      await deleteDoc(doc(db, 'coreSubTasks', id));
      toast.success('Kernsubtaak verwijderd');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `coreSubTasks/${id}`);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white">Kerntaken & Subtaken</h2>
          <p className="text-slate-500 dark:text-slate-400">Definieer de hiërarchische structuur van je kerntaken.</p>
        </div>
        <button 
          onClick={() => setIsAddingCoreTask(true)}
          className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold transition-all shadow-lg shadow-blue-500/20"
        >
          <Plus size={20} />
          Nieuwe Kerntaak
        </button>
      </div>

      {isAddingCoreTask && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-slate-200 dark:border-slate-800 shadow-xl animate-in fade-in zoom-in duration-200">
          <h3 className="text-xl font-bold mb-6 text-slate-900 dark:text-white">Nieuwe Kerntaak</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Naam</label>
              <input 
                type="text" 
                value={newCoreTask.name}
                onChange={(e) => setNewCoreTask({ ...newCoreTask, name: e.target.value })}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Bijv. Project Management"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Kleur</label>
              <input 
                type="color" 
                value={newCoreTask.color}
                onChange={(e) => setNewCoreTask({ ...newCoreTask, color: e.target.value })}
                className="w-full h-12 p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
              />
            </div>
            <div className="md:col-span-2 space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Beschrijving</label>
              <textarea 
                value={newCoreTask.description}
                onChange={(e) => setNewCoreTask({ ...newCoreTask, description: e.target.value })}
                className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px]"
                placeholder="Wat houdt deze kerntaak in?"
              />
            </div>
          </div>
          <div className="flex gap-4">
            <button 
              onClick={handleAddCoreTask}
              className="px-8 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all"
            >
              Opslaan
            </button>
            <button 
              onClick={() => setIsAddingCoreTask(false)}
              className="px-8 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
            >
              Annuleren
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6">
        {coreTasks.map(task => (
          <div key={task.id} className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="p-6 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => toggleExpand(task.id)}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  {expandedTasks.has(task.id) ? <ChevronDown size={20} /> : <ChevronRight size={20} />}
                </button>
                <div className="w-3 h-10 rounded-full" style={{ backgroundColor: task.color }}></div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">{task.name}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{task.description || 'Geen beschrijving'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => {
                    setEditingCoreTask(task.id);
                    setEditCoreTaskForm({ name: task.name, description: task.description || '', color: task.color || '#3b82f6' });
                  }}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-blue-600 transition-colors"
                >
                  <Edit2 size={20} />
                </button>
                <button 
                  onClick={() => handleDeleteCoreTask(task.id)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-red-600 transition-colors"
                >
                  <Trash2 size={20} />
                </button>
              </div>
            </div>

            {expandedTasks.has(task.id) && (
              <div className="px-6 pb-6 pt-2 bg-slate-50/50 dark:bg-slate-800/20 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Kernsubtaken</h4>
                  <button 
                    onClick={() => setIsAddingSubTask(task.id)}
                    className="text-xs font-bold text-blue-600 flex items-center gap-1 hover:underline"
                  >
                    <Plus size={14} />
                    Subtaak Toevoegen
                  </button>
                </div>

                {isAddingSubTask === task.id && (
                  <div className="mb-4 p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm animate-in slide-in-from-top-2 duration-200">
                    <div className="grid grid-cols-1 gap-4 mb-4">
                      <input 
                        type="text" 
                        value={newSubTask.name}
                        onChange={(e) => setNewSubTask({ ...newSubTask, name: e.target.value })}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none text-sm"
                        placeholder="Subtaak naam"
                      />
                      <textarea 
                        value={newSubTask.description}
                        onChange={(e) => setNewSubTask({ ...newSubTask, description: e.target.value })}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none text-sm min-h-[60px]"
                        placeholder="Beschrijving (optioneel)"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => handleAddSubTask(task.id)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold"
                      >
                        Opslaan
                      </button>
                      <button 
                        onClick={() => setIsAddingSubTask(null)}
                        className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-xs font-bold"
                      >
                        Annuleren
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {coreSubTasks.filter(st => st.coreTaskId === task.id).map(st => (
                    <div key={st.id} className="flex items-center justify-between p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 group">
                      <div className="flex items-center gap-3">
                        <Layers size={16} className="text-slate-400" />
                        <div>
                          <div className="font-medium text-slate-700 dark:text-slate-200">{st.name}</div>
                          {st.description && <p className="text-xs text-slate-400">{st.description}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button 
                          onClick={() => {
                            setEditingSubTask(st.id);
                            setEditSubTaskForm({ 
                              name: st.name, 
                              description: st.description || '',
                              coreTaskId: st.coreTaskId
                            });
                          }}
                          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-blue-600 transition-colors"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button 
                          onClick={() => handleDeleteSubTask(st.id)}
                          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-red-600 transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {coreSubTasks.filter(st => st.coreTaskId === task.id).length === 0 && (
                    <div className="text-center py-4 text-sm text-slate-400 italic">Nog geen subtaken toegevoegd.</div>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Edit Modals */}
      {editingCoreTask && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-2xl w-full shadow-2xl">
            <h3 className="text-2xl font-bold mb-6">Kerntaak Wijzigen</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div className="space-y-2">
                <label className="text-sm font-medium">Naam</label>
                <input 
                  type="text" 
                  value={editCoreTaskForm.name}
                  onChange={(e) => setEditCoreTaskForm({ ...editCoreTaskForm, name: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Kleur</label>
                <input 
                  type="color" 
                  value={editCoreTaskForm.color}
                  onChange={(e) => setEditCoreTaskForm({ ...editCoreTaskForm, color: e.target.value })}
                  className="w-full h-12 p-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
                />
              </div>
              <div className="md:col-span-2 space-y-2">
                <label className="text-sm font-medium">Beschrijving</label>
                <textarea 
                  value={editCoreTaskForm.description}
                  onChange={(e) => setEditCoreTaskForm({ ...editCoreTaskForm, description: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px]"
                />
              </div>
            </div>
            <div className="flex gap-4">
              <button 
                onClick={() => handleUpdateCoreTask(editingCoreTask)}
                className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all"
              >
                Opslaan
              </button>
              <button 
                onClick={() => setEditingCoreTask(null)}
                className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl font-bold hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                Annuleren
              </button>
            </div>
          </div>
        </div>
      )}

      {editingSubTask && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 max-w-md w-full shadow-2xl">
            <h3 className="text-2xl font-bold mb-6">Kernsubtaak Wijzigen</h3>
            <div className="space-y-4 mb-8">
              <div className="space-y-2">
                <label className="text-sm font-medium">Naam</label>
                <input 
                  type="text" 
                  value={editSubTaskForm.name}
                  onChange={(e) => setEditSubTaskForm({ ...editSubTaskForm, name: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Kerntaak</label>
                <select 
                  value={editSubTaskForm.coreTaskId}
                  onChange={(e) => setEditSubTaskForm({ ...editSubTaskForm, coreTaskId: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {coreTasks.map(task => (
                    <option key={task.id} value={task.id}>{task.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Beschrijving</label>
                <textarea 
                  value={editSubTaskForm.description}
                  onChange={(e) => setEditSubTaskForm({ ...editSubTaskForm, description: e.target.value })}
                  className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 min-h-[80px]"
                />
              </div>
            </div>
            <div className="flex gap-4">
              <button 
                onClick={() => handleUpdateSubTask(editingSubTask)}
                className="flex-1 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all"
              >
                Opslaan
              </button>
              <button 
                onClick={() => setEditingSubTask(null)}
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
