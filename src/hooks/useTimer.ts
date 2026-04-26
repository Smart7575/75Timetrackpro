import { useState, useEffect, useCallback, useRef } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { collection, addDoc, setDoc, doc, serverTimestamp } from 'firebase/firestore';
import { TimeRegistration, ActivityType } from '../types';

interface ActiveTimer {
  projectId: string;
  projectName: string;
  activityId: string;
  activityName: string;
  startTime: number; // timestamp
  lastTick?: number; // timestamp for resuming
  elapsed: number; // seconds
  classification: ActivityType;
  notes?: string;
}

export function useTimer() {
  const [activeTimer, setActiveTimer] = useState<ActiveTimer | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Load timer from localStorage on mount
  useEffect(() => {
    const savedTimer = localStorage.getItem('activeTimer');
    if (savedTimer) {
      const parsed = JSON.parse(savedTimer);
      const now = Date.now();
      const elapsedSinceStart = Math.floor((now - (parsed.lastTick || parsed.startTime)) / 1000);
      setActiveTimer({
        ...parsed,
        elapsed: parsed.elapsed + Math.max(0, elapsedSinceStart),
      });
    }
  }, []);

  // Update elapsed time every second and persist to localStorage
  useEffect(() => {
    if (activeTimer) {
      timerRef.current = setInterval(() => {
        setActiveTimer(prev => {
          if (!prev) return null;
          const updated = { 
            ...prev, 
            elapsed: prev.elapsed + 1,
            lastTick: Date.now()
          };
          localStorage.setItem('activeTimer', JSON.stringify(updated));
          return updated;
        });
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [!!activeTimer]);

  // Initial persist timer to localStorage
  useEffect(() => {
    if (activeTimer && !localStorage.getItem('activeTimer')) {
      localStorage.setItem('activeTimer', JSON.stringify(activeTimer));
    } else if (!activeTimer) {
      localStorage.removeItem('activeTimer');
    }
  }, [activeTimer]);

  const startTimer = useCallback((projectId: string, projectName: string, activityId: string, activityName: string, classification: ActivityType, notes?: string) => {
    if (activeTimer) {
      // Stop current timer first
      stopTimer();
    }
    setActiveTimer({
      projectId,
      projectName,
      activityId,
      activityName,
      startTime: Date.now(),
      elapsed: 0,
      classification,
      notes
    });
  }, [activeTimer]);

  const stopTimer = useCallback(async () => {
    if (!activeTimer || !auth.currentUser) return;

    const now = new Date();
    const startTimeDate = new Date(activeTimer.startTime);

    const registration: Partial<TimeRegistration> = {
      ownerId: auth.currentUser.uid,
      projectId: activeTimer.projectId,
      activityId: activeTimer.activityId,
      date: now.toISOString(),
      startTime: startTimeDate.toISOString(),
      endTime: now.toISOString(),
      duration: activeTimer.elapsed,
      classification: activeTimer.classification,
      type: 'timer',
      notes: activeTimer.notes || `Timer sessie voor ${activeTimer.activityName}`
    };

    try {
      const regRef = doc(collection(db, 'timeRegistrations'));
      await setDoc(regRef, {
        id: regRef.id,
        ...registration,
        createdAt: serverTimestamp()
      });
      setActiveTimer(null);
      localStorage.removeItem('activeTimer');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'timeRegistrations');
    }
  }, [activeTimer]);

  const formatTime = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return {
    activeTimer,
    startTimer,
    stopTimer,
    formatTime
  };
}
