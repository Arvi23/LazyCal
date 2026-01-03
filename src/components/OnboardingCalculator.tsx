import React, { useState, useEffect } from 'react';
import { MacroGoals, UserProfile } from '../types';
import { calculateMacros } from '../services/calculatorService';

interface OnboardingCalculatorProps {
  onSave: (goals: MacroGoals, profile: UserProfile) => void;
  onCancel: () => void;
  isFirstRun: boolean;
  initialProfile?: UserProfile | null;
}

const OnboardingCalculator: React.FC<OnboardingCalculatorProps> = ({ onSave, onCancel, isFirstRun, initialProfile }) => {
  const [weight, setWeight] = useState<number>(75);
  const [height, setHeight] = useState<number>(175);
  const [age, setAge] = useState<number>(30);
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [activity, setActivity] = useState<number>(1.2);
  const [goal, setGoal] = useState<'cut' | 'maintain' | 'bulk'>('maintain');
  const [formula, setFormula] = useState<'mifflin' | 'harris'>('mifflin');
  const [wakeTime, setWakeTime] = useState<string>('06:00');
  const [weightUpdateFrequency, setWeightUpdateFrequency] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  useEffect(() => {
    if (initialProfile) {
      setWeight(initialProfile.weight);
      setHeight(initialProfile.height);
      setAge(initialProfile.age);
      setGender(initialProfile.gender);
      setActivity(initialProfile.activity);
      setGoal(initialProfile.goal);
      setFormula(initialProfile.formula || 'mifflin');
      setWakeTime(initialProfile.wakeTime || '06:00');
      setWeightUpdateFrequency(initialProfile.weightUpdateFrequency || 'weekly');
    }
  }, [initialProfile]);

  const handleCalculate = () => {
    const profile: UserProfile = {
      gender,
      age,
      weight,
      height,
      activity,
      goal,
      formula,
      wakeTime,
      weightUpdateFrequency,
      lastWeightUpdate: Date.now()
    };

    const goals = calculateMacros(profile);
    onSave(goals, profile);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 w-full max-w-md rounded-2xl border border-slate-800 p-6 shadow-2xl animate-slide-up max-h-[90vh] overflow-y-auto">
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-emerald-400">
            {isFirstRun ? "Welcome to LazyCal" : "Recalculate Goals"}
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Let's calculate your personalized macro targets.
          </p>
        </div>

        <div className="space-y-4">

          {/* Formula Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Calculation Method</label>
            <div className="flex bg-slate-800 rounded-lg p-1">
              <button
                onClick={() => setFormula('mifflin')}
                className={`flex-1 py-2 rounded-md text-sm font-medium transition ${formula === 'mifflin' ? 'bg-slate-600 text-white' : 'text-slate-400'}`}
              >Mifflin-St Jeor</button>
              <button
                onClick={() => setFormula('harris')}
                className={`flex-1 py-2 rounded-md text-sm font-medium transition ${formula === 'harris' ? 'bg-slate-600 text-white' : 'text-slate-400'}`}
              >Harris-Benedict</button>
            </div>
            <p className="text-[10px] text-slate-500 mt-1 px-1">
              {formula === 'mifflin' ? 'Generally considered more accurate for modern populations.' : 'The classic formula, widely used in clinical settings.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Gender</label>
              <div className="flex bg-slate-800 rounded-lg p-1">
                <button
                  onClick={() => setGender('male')}
                  className={`flex-1 py-2 rounded-md text-sm font-medium transition ${gender === 'male' ? 'bg-slate-600 text-white' : 'text-slate-400'}`}
                >Male</button>
                <button
                  onClick={() => setGender('female')}
                  className={`flex-1 py-2 rounded-md text-sm font-medium transition ${gender === 'female' ? 'bg-slate-600 text-white' : 'text-slate-400'}`}
                >Female</button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Age</label>
              <input
                type="number"
                value={age || ''}
                onChange={(e) => setAge(Number(e.target.value))}
                className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Weight (kg)</label>
              <input
                type="number"
                value={weight || ''}
                onChange={(e) => setWeight(Number(e.target.value))}
                className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Height (cm)</label>
              <input
                type="number"
                value={height || ''}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Activity Level</label>
            <select
              value={activity}
              onChange={(e) => setActivity(Number(e.target.value))}
              className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none appearance-none"
            >
              <option value={1.0}>BMR (No Exercise / Basal Rate)</option>
              <option value={1.2}>Sedentary (Office job, little exercise)</option>
              <option value={1.375}>Light (Exercise 1-3 days/week)</option>
              <option value={1.55}>Moderate (Exercise 3-5 days/week)</option>
              <option value={1.725}>Active (Heavy exercise 6-7 days/week)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Goal</label>
            <div className="flex bg-slate-800 rounded-lg p-1">
              <button
                onClick={() => setGoal('cut')}
                className={`flex-1 py-2 rounded-md text-sm font-medium transition ${goal === 'cut' ? 'bg-red-900/50 text-red-200' : 'text-slate-400'}`}
              >Lose Fat</button>
              <button
                onClick={() => setGoal('maintain')}
                className={`flex-1 py-2 rounded-md text-sm font-medium transition ${goal === 'maintain' ? 'bg-blue-900/50 text-blue-200' : 'text-slate-400'}`}
              >Maintain</button>
              <button
                onClick={() => setGoal('bulk')}
                className={`flex-1 py-2 rounded-md text-sm font-medium transition ${goal === 'bulk' ? 'bg-emerald-900/50 text-emerald-200' : 'text-slate-400'}`}
              >Build Muscle</button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Wake Time</label>
              <input
                type="time"
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Weigh-in Frequency</label>
              <select
                value={weightUpdateFrequency}
                onChange={(e) => setWeightUpdateFrequency(e.target.value as any)}
                className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none appearance-none"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
          </div>

        </div>

        <div className="mt-8 flex gap-3">
          {!isFirstRun && (
            <button
              onClick={onCancel}
              className="flex-1 py-3 px-4 rounded-lg font-medium text-slate-300 hover:bg-slate-800 transition"
            >
              Cancel
            </button>
          )}
          <button
            onClick={handleCalculate}
            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 rounded-lg font-bold shadow-lg shadow-emerald-900/20"
          >
            Calculate & Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default OnboardingCalculator;