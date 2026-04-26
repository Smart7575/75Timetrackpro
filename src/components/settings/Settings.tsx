import React, { useState, useEffect } from 'react';
import { 
  User, 
  Briefcase, 
  Target, 
  Globe, 
  Moon, 
  Sun, 
  Monitor,
  Plus,
  Trash2,
  Save,
  CheckCircle2
} from 'lucide-react';
import { db, auth, handleFirestoreError, OperationType } from '../../firebase';
import { doc, updateDoc, onSnapshot, collection, query, where, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { UserProfile, Language, Theme, CoreTask } from '../../types';
import { useData } from '../../contexts/DataContext';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

export default function Settings() {
  const { coreTasks: allCoreTasks, loading: dataLoading } = useData();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [coreTasks, setCoreTasks] = useState<CoreTask[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [newTask, setNewTask] = useState('');
  const [activityType, setActivityType] = useState<'core' | 'additional'>('core');

  useEffect(() => {
    setCoreTasks(allCoreTasks);
  }, [allCoreTasks]);

  useEffect(() => {
    if (!auth.currentUser) return;

    const profileUnsub = onSnapshot(doc(db, 'users', auth.currentUser.uid), (snap) => {
      if (snap.exists()) setProfile(snap.data() as UserProfile);
    });

    return () => {
      profileUnsub();
    };
  }, []);

  const handleUpdateProfile = async (updates: Partial<UserProfile>) => {
    if (!auth.currentUser || !profile) return;
    setIsSaving(true);
    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), updates);
      toast.success('Instellingen bijgewerkt');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
    } finally {
      setIsSaving(false);
    }
  };

  const addActivityCategory = async () => {
    if (!newTask || !profile || !auth.currentUser) return;
    
    if (activityType === 'core') {
      if (coreTasks.some(t => t.name.toLowerCase() === newTask.toLowerCase())) {
        toast.error('Kerntaak bestaat al');
        return;
      }
      try {
        const docRef = doc(collection(db, 'coreTasks'));
        await setDoc(docRef, {
          id: docRef.id,
          name: newTask,
          ownerId: auth.currentUser.uid,
          createdAt: serverTimestamp()
        });
        toast.success('Kerntaak toegevoegd');
        setNewTask('');
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'coreTasks');
      }
    } else {
      const currentCategories = profile.additionalTasks || [];
      if (currentCategories.includes(newTask)) {
        toast.error('Categorie bestaat al');
        return;
      }
      handleUpdateProfile({ additionalTasks: [...currentCategories, newTask] });
      setNewTask('');
    }
  };

  const removeActivityCategory = async (category: string | CoreTask, type: 'core' | 'additional') => {
    if (!profile || !auth.currentUser) return;
    
    if (type === 'core' && typeof category !== 'string') {
      try {
        await deleteDoc(doc(db, 'coreTasks', category.id));
        toast.success('Kerntaak verwijderd');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `coreTasks/${category.id}`);
      }
    } else if (type === 'additional' && typeof category === 'string') {
      const currentCategories = profile.additionalTasks || [];
      handleUpdateProfile({ additionalTasks: currentCategories.filter(t => t !== category) });
    }
  };

  if (!profile) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-12 pb-20">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white">Instellingen</h2>
          <p className="text-slate-500 dark:text-slate-400">Beheer je profiel, functieprofiel en voorkeuren.</p>
        </div>
      </div>

      {/* Profile Section */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <User size={20} className="text-blue-600" />
            <h3 className="font-bold text-slate-800 dark:text-slate-200">Persoonlijk Profiel</h3>
          </div>
        </div>
        <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <label className="text-sm font-medium">Naam</label>
            <input 
              type="text" 
              value={profile.displayName}
              onChange={(e) => handleUpdateProfile({ displayName: e.target.value })}
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">E-mail</label>
            <input 
              type="email" 
              value={profile.email}
              disabled
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none opacity-50"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Functietitel</label>
            <input 
              type="text" 
              value={profile.jobTitle || ''}
              onChange={(e) => handleUpdateProfile({ jobTitle: e.target.value })}
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Bijv. Senior Developer"
            />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Afdeling</label>
            <input 
              type="text" 
              value={profile.department || ''}
              onChange={(e) => handleUpdateProfile({ department: e.target.value })}
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Bijv. Engineering"
            />
          </div>
        </div>
      </section>

      {/* Job Profile Section */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <Briefcase size={20} className="text-blue-600" />
            <h3 className="font-bold text-slate-800 dark:text-slate-200">Functieprofiel & Activiteitscategorieën</h3>
          </div>
        </div>
        <div className="p-8 space-y-8">
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest">Activiteitscategorieën Beheren</h4>
            <div className="flex gap-4">
              <input 
                type="text" 
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && addActivityCategory()}
                className="flex-1 p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Nieuwe categorie toevoegen..."
              />
              <select 
                value={activityType}
                onChange={(e) => setActivityType(e.target.value as 'core' | 'additional')}
                className="p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-none"
              >
                <option value="core">Kernactiviteit</option>
                <option value="additional">Aanvullend</option>
              </select>
              <button 
                onClick={addActivityCategory}
                className="px-6 py-3 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 transition-all flex items-center gap-2"
              >
                <Plus size={20} />
                Toevoegen
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <h5 className="font-bold text-green-600 flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                Kernactiviteiten
              </h5>
              <div className="space-y-2">
                {coreTasks.map((task) => (
                  <div key={task.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl group">
                    <span className="text-sm font-medium">{task.name}</span>
                    <button 
                      onClick={() => removeActivityCategory(task, 'core')}
                      className="p-1.5 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                {coreTasks.length === 0 && (
                  <div className="text-sm text-slate-400 italic py-2">Nog geen kernactiviteiten gedefinieerd.</div>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <h5 className="font-bold text-orange-600 flex items-center gap-2">
                <div className="w-2 h-2 bg-orange-500 rounded-full"></div>
                Aanvullende Activiteiten
              </h5>
              <div className="space-y-2">
                {profile.additionalTasks?.map((task) => (
                  <div key={task} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl group">
                    <span className="text-sm font-medium">{task}</span>
                    <button 
                      onClick={() => removeActivityCategory(task, 'additional')}
                      className="p-1.5 text-slate-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                {(!profile.additionalTasks || profile.additionalTasks.length === 0) && (
                  <div className="text-sm text-slate-400 italic py-2">Nog geen aanvullende activiteiten gedefinieerd.</div>
                )}
              </div>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-sm font-bold text-slate-400 uppercase tracking-widest mb-6">Streefpercentages</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <div className="flex justify-between">
                  <label className="text-sm font-medium">Kernactiviteiten (%)</label>
                  <span className="text-sm font-bold text-blue-600">{profile.targetPercentages?.core}%</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="100" 
                  value={profile.targetPercentages?.core}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    handleUpdateProfile({ 
                      targetPercentages: { core: val, additional: 100 - val } 
                    });
                  }}
                  className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
              </div>
              <div className="space-y-4">
                <div className="flex justify-between">
                  <label className="text-sm font-medium">Aanvullende activiteiten (%)</label>
                  <span className="text-sm font-bold text-orange-600">{profile.targetPercentages?.additional}%</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="100" 
                  value={profile.targetPercentages?.additional}
                  disabled
                  className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none opacity-50"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Preferences Section */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50">
          <div className="flex items-center gap-3">
            <Globe size={20} className="text-blue-600" />
            <h3 className="font-bold text-slate-800 dark:text-slate-200">Voorkeuren</h3>
          </div>
        </div>
        <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-4">
            <label className="text-sm font-medium flex items-center gap-2">
              <Globe size={16} />
              Taal
            </label>
            <div className="flex gap-2">
              {(['nl', 'en'] as Language[]).map((lang) => (
                <button
                  key={lang}
                  onClick={() => handleUpdateProfile({ language: lang })}
                  className={cn(
                    "flex-1 py-3 rounded-xl font-bold border transition-all",
                    profile.language === lang 
                      ? "bg-blue-600 border-blue-600 text-white" 
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  )}
                >
                  {lang === 'nl' ? 'Nederlands' : 'English'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <label className="text-sm font-medium flex items-center gap-2">
              <Moon size={16} />
              Thema
            </label>
            <div className="flex gap-2">
              {(['light', 'dark', 'system'] as Theme[]).map((t) => (
                <button
                  key={t}
                  onClick={() => handleUpdateProfile({ theme: t })}
                  className={cn(
                    "flex-1 py-3 rounded-xl font-bold border transition-all flex items-center justify-center gap-2",
                    profile.theme === t 
                      ? "bg-blue-600 border-blue-600 text-white" 
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  )}
                >
                  {t === 'light' && <Sun size={16} />}
                  {t === 'dark' && <Moon size={16} />}
                  {t === 'system' && <Monitor size={16} />}
                  <span className="capitalize">{t}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
