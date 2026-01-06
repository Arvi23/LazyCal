export interface FoodLogItem {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  weightGrams?: number;
  timestamp: number;
  type: 'meal' | 'barcode' | 'manual';
  category?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
}

export interface DailyStats {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MacroGoals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface WeightLog {
  date: number;
  weight: number;
}

export interface UserProfile {
  gender: 'male' | 'female';
  age: number;
  weight: number;
  height: number;
  activity: number;
  goal: 'cut' | 'maintain' | 'bulk';
  formula: 'mifflin' | 'harris';
  wakeTime?: string; // HH:MM 24h format
  weightUpdateFrequency?: 'daily' | 'weekly' | 'monthly';
  lastWeightUpdate?: number;
  weightHistory?: WeightLog[];
}

export interface MealAnalysisResult {
  foodName: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  weightGrams: number;
  confidence?: number;
}

export enum AppView {
  DASHBOARD = 'DASHBOARD',
  SCAN_MEAL = 'SCAN_MEAL',
  SCAN_BARCODE = 'SCAN_BARCODE',
  SETTINGS = 'SETTINGS',
  TEXT_INPUT = 'TEXT_INPUT',
}