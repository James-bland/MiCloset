export type FitnessLogSource = 'apple_shortcut' | 'manual' | 'webhook';

export interface FitnessSettings {
  user_id: string;
  move_goal: number;
  exercise_goal: number;
  stand_goal: number;
  steps_goal: number;
  sync_token: string;
  updated_at: string;
}

export interface FitnessDailyLog {
  id: string;
  user_id: string;
  log_date: string; // YYYY-MM-DD
  move_kcal: number;
  exercise_min: number;
  stand_hours: number;
  steps: number;
  workout_notes: string | null;
  source: FitnessLogSource;
  synced_at: string;
  created_at: string;
  updated_at: string;
}

export interface FitnessGoalsInput {
  move_goal: number;
  exercise_goal: number;
  stand_goal: number;
  steps_goal: number;
}

export interface FitnessManualLogInput {
  log_date: string;
  move_kcal: number;
  exercise_min: number;
  stand_hours: number;
  steps: number;
  workout_notes?: string | null;
}
