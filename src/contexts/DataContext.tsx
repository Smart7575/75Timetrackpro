import React, { createContext, useContext, useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, or } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useAuth } from '../App';
import { Project, Activity, CoreTask, CoreSubTask } from '../types';

interface DataContextType {
  projects: Project[];
  activities: Activity[];
  coreTasks: CoreTask[];
  coreSubTasks: CoreSubTask[];
  loading: boolean;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export function useData() {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within a DataProvider');
  return context;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [coreTasks, setCoreTasks] = useState<CoreTask[]>([]);
  const [coreSubTasks, setCoreSubTasks] = useState<CoreSubTask[]>([]);
  const [loading, setLoading] = useState(true);

  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [activitiesLoaded, setActivitiesLoaded] = useState(false);
  const [coreTasksLoaded, setCoreTasksLoaded] = useState(false);
  const [coreSubTasksLoaded, setCoreSubTasksLoaded] = useState(false);

  useEffect(() => {
    if (!user) {
      setProjects([]);
      setActivities([]);
      setCoreTasks([]);
      setCoreSubTasks([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setProjectsLoaded(false);
    setActivitiesLoaded(false);
    setCoreTasksLoaded(false);
    setCoreSubTasksLoaded(false);

    const projectsQuery = query(
      collection(db, 'projects'), 
      or(where('ownerId', '==', user.uid), where('userId', '==', user.uid))
    );
    const projectsUnsub = onSnapshot(projectsQuery, (snap) => {
      setProjects(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project)));
      setProjectsLoaded(true);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'projects');
      setProjectsLoaded(true); // Still mark as loaded to avoid infinite loading
    });

    const activitiesQuery = query(
      collection(db, 'activities'), 
      or(where('ownerId', '==', user.uid), where('userId', '==', user.uid))
    );
    const tasksQuery = query(
      collection(db, 'tasks'), 
      or(where('ownerId', '==', user.uid), where('userId', '==', user.uid))
    );

    const handleActivities = (snap: any, isTasks = false) => {
      const newActivities = snap.docs.map((doc: any) => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          ownerId: data.ownerId || data.userId,
          projectId: data.projectId || data.project_id,
          coreSubTaskId: data.coreSubTaskId || data.subTaskId,
          coreTaskId: data.coreTaskId || data.core_task_id
        } as Activity;
      });

      setActivities(prev => {
        const otherSource = isTasks ? prev.filter(a => !snap.docs.find((d: any) => d.id === a.id)) : prev;
        const combined = [...newActivities, ...otherSource];
        // Remove duplicates by ID
        return Array.from(new Map(combined.map(item => [item.id, item])).values());
      });
      setActivitiesLoaded(true);
    };

    const activitiesUnsub = onSnapshot(activitiesQuery, (snap) => handleActivities(snap), (error) => {
      handleFirestoreError(error, OperationType.GET, 'activities');
      setActivitiesLoaded(true);
    });

    const tasksUnsub = onSnapshot(tasksQuery, (snap) => handleActivities(snap, true), (error) => {
      // Silently fail for tasks if it doesn't exist or we don't have permission
      setActivitiesLoaded(true);
    });

    const coreTasksQuery = query(
      collection(db, 'coreTasks'), 
      or(where('ownerId', '==', user.uid), where('userId', '==', user.uid))
    );
    const coreTasksUnsub = onSnapshot(coreTasksQuery, (snap) => {
      const tasks = snap.docs.map(doc => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          ownerId: data.ownerId || data.userId
        } as CoreTask;
      });
      setCoreTasks(tasks.sort((a, b) => a.name.localeCompare(b.name)));
      setCoreTasksLoaded(true);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'coreTasks');
      setCoreTasksLoaded(true);
    });

    const coreSubTasksQuery = query(
      collection(db, 'coreSubTasks'), 
      or(where('ownerId', '==', user.uid), where('userId', '==', user.uid))
    );
    const subTasksQuery = query(
      collection(db, 'subTasks'), 
      or(where('ownerId', '==', user.uid), where('userId', '==', user.uid))
    );

    const handleSubTasks = (snap: any, isOld = false) => {
      const newSubTasks = snap.docs.map((doc: any) => {
        const data = doc.data();
        return { 
          id: doc.id, 
          ...data,
          ownerId: data.ownerId || data.userId,
          coreTaskId: data.coreTaskId || data.core_task_id
        } as CoreSubTask;
      });

      setCoreSubTasks(prev => {
        const otherSource = isOld ? prev.filter(st => !snap.docs.find((d: any) => d.id === st.id)) : prev;
        const combined = [...newSubTasks, ...otherSource];
        const unique = Array.from(new Map(combined.map(item => [item.id, item])).values());
        return unique.sort((a, b) => a.name.localeCompare(b.name));
      });
      setCoreSubTasksLoaded(true);
    };

    const coreSubTasksUnsub = onSnapshot(coreSubTasksQuery, (snap) => handleSubTasks(snap), (error) => {
      handleFirestoreError(error, OperationType.GET, 'coreSubTasks');
      setCoreSubTasksLoaded(true);
    });

    const subTasksUnsub = onSnapshot(subTasksQuery, (snap) => handleSubTasks(snap, true), (error) => {
      setCoreSubTasksLoaded(true);
    });

    return () => {
      projectsUnsub();
      activitiesUnsub();
      tasksUnsub();
      coreTasksUnsub();
      coreSubTasksUnsub();
      subTasksUnsub();
    };
  }, [user]);

  useEffect(() => {
    if (projectsLoaded && activitiesLoaded && coreTasksLoaded && coreSubTasksLoaded) {
      setLoading(false);
    }
  }, [projectsLoaded, activitiesLoaded, coreTasksLoaded, coreSubTasksLoaded]);

  return (
    <DataContext.Provider value={{ projects, activities, coreTasks, coreSubTasks, loading }}>
      {children}
    </DataContext.Provider>
  );
}
