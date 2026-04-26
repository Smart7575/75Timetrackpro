export type ActivityType = 'core' | 'additional' | 'non-productive';
export type ProjectStatus = 'active' | 'paused' | 'closed';
export type ActivityStatus = 'open' | 'in-progress' | 'completed';
export type RegistrationType = 'timer' | 'manual' | 'agenda';
export type Theme = 'light' | 'dark' | 'system';
export type Language = 'nl' | 'en';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  jobTitle?: string;
  department?: string;
  coreTasks?: string[];
  additionalTasks?: string[];
  targetPercentages?: {
    core: number;
    additional: number;
  };
  language: Language;
  theme: Theme;
}

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  color: string;
  client?: string;
  startDate?: string;
  endDate?: string;
  status: ProjectStatus;
  budgetHours?: number;
}

export interface CoreTask {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  color?: string;
}

export interface CoreSubTask {
  id: string;
  ownerId: string;
  coreTaskId: string;
  name: string;
  description?: string;
}

export interface Activity {
  id: string;
  projectId: string;
  ownerId: string;
  name: string;
  description?: string;
  type: ActivityType;
  estimatedDuration?: number;
  status: ActivityStatus;
  labels?: string[];
  coreSubTaskId?: string; // Link to a core subtask
  coreTaskId?: string;    // Link to the parent core task
}

export interface TimeRegistration {
  id: string;
  ownerId: string;
  projectId: string;
  activityId: string; // Renamed from taskId
  date: string;
  startTime?: string;
  endTime?: string;
  duration: number; // in seconds
  classification: ActivityType;
  notes?: string;
  type: RegistrationType;
  coreSubTaskId?: string; // Denormalized for reporting
  coreTaskId?: string;    // Denormalized for reporting
}

export interface AgendaEvent {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  date: string;
  startTime: string;
  endTime: string;
  projectId?: string;
  activityId?: string; // Renamed from taskId
  isConfirmed?: boolean;
  isRecurring?: boolean;
  notes?: string;
}
