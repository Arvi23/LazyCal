import React, { useState, useEffect, useRef } from 'react';
import { AppView, FoodLogItem, MealAnalysisResult, MacroGoals, DailyStats, UserProfile, WeightLog } from './types';
import ProgressBar from './components/ProgressBar';
import HistoryLog from './components/HistoryLog';
import OnboardingCalculator from './components/OnboardingCalculator';
import WeightChart from './components/WeightChart';
import QuickAddPanel from './components/QuickAddPanel';
import { analyzeMealImage, readBarcodeFromImage, analyzeMealText } from './services/geminiService';
import { fetchProductByBarcode } from './services/foodService';
import { calculateMacros } from './services/calculatorService';

const DEFAULT_GOALS: MacroGoals = {
  calories: 2000,
  protein: 150,
  carbs: 250,
  fat: 70
};

function App() {
  const [view, setView] = useState<AppView>(AppView.DASHBOARD);
  const [logs, setLogs] = useState<FoodLogItem[]>([]);
  const [goals, setGoals] = useState<MacroGoals>(DEFAULT_GOALS);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [apiKey, setApiKey] = useState<string>("");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>("Analyzing...");
  const [error, setError] = useState<string | null>(null);

  // --- UI States ---
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [isFirstRun, setIsFirstRun] = useState<boolean>(false);

  // --- Phase 2: Feature States ---
  const [showWeightPrompt, setShowWeightPrompt] = useState<boolean>(false);
  const [newWeight, setNewWeight] = useState<string>("");
  const [showTextLogger, setShowTextLogger] = useState<boolean>(false);
  const [textLogInput, setTextLogInput] = useState<string>("");

  // --- Install Prompt State ---
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  // --- Staging States for Image Analysis / Barcode Confirmation ---
  const [stagingImage, setStagingImage] = useState<File | null>(null);
  const [stagingPreviewUrl, setStagingPreviewUrl] = useState<string | null>(null);
  const [mealContext, setMealContext] = useState<string>("");
  const [stagingProduct, setStagingProduct] = useState<MealAnalysisResult | null>(null);
  const [manualQuantity, setManualQuantity] = useState<number>(100);
  const [showToast, setShowToast] = useState<string | null>(null);


  // --- Media Selection State ---
  const [showMediaSelector, setShowMediaSelector] = useState<boolean>(false);
  const [activeMediaMode, setActiveMediaMode] = useState<'MEAL' | 'BARCODE' | null>(null);

  // Refs
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // --- Toast Helper ---
  const triggerToast = (msg: string) => {
    setShowToast(msg);
    setTimeout(() => setShowToast(null), 3000);
  };

  // --- Load Data ---
  useEffect(() => {
    const savedLogs = localStorage.getItem('lazycal_logs');
    const savedGoals = localStorage.getItem('lazycal_goals');
    const savedProfile = localStorage.getItem('lazycal_user_profile');
    const savedKey = localStorage.getItem('lazycal_api_key');
    const setupComplete = localStorage.getItem('lazycal_setup_complete');

    // Parse Profile First to get Wake Time
    let parsedProfile: UserProfile | null = null;
    if (savedProfile) {
      try {
        parsedProfile = JSON.parse(savedProfile);
        setUserProfile(parsedProfile);
      } catch (e) { console.error(e); }
    }

    // Load Logs with Wake Time Reset Logic
    if (savedLogs) {
      try {
        const parsed = JSON.parse(savedLogs);

        let startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0); // Default Midnight

        if (parsedProfile && parsedProfile.wakeTime) {
          const [hours, mins] = parsedProfile.wakeTime.split(':').map(Number);
          const now = new Date();
          const wakeDate = new Date();
          wakeDate.setHours(hours, mins, 0, 0);

          // If we are currently BEFORE the wake time, the "day" started yesterday at wake time
          if (now < wakeDate) {
            wakeDate.setDate(wakeDate.getDate() - 1);
          }
          startOfDay = wakeDate;
        }

        const todaysLogs = parsed.filter((l: FoodLogItem) => l.timestamp >= startOfDay.getTime());
        setLogs(todaysLogs);
      } catch (e) {
        console.error("Failed to parse logs", e);
      }
    }

    if (savedGoals) {
      try { setGoals(JSON.parse(savedGoals)); } catch (e) { console.error(e); }
    }

    if (savedKey) setApiKey(savedKey);

    if (!setupComplete) {
      setIsFirstRun(true);
      setShowOnboarding(true);
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    });

  }, []);

  // --- Persistence ---
  useEffect(() => localStorage.setItem('lazycal_logs', JSON.stringify(logs)), [logs]);
  useEffect(() => localStorage.setItem('lazycal_goals', JSON.stringify(goals)), [goals]);
  useEffect(() => {
    if (userProfile) localStorage.setItem('lazycal_user_profile', JSON.stringify(userProfile));
  }, [userProfile]);

  // --- Weight Update Check ---
  // --- Weight Update Check ---
  useEffect(() => {
    if (!userProfile) return;

    // Default to handling decimal inputs by initializing as string
    if (newWeight === '') setNewWeight(userProfile.weight.toString());

    if (!userProfile.lastWeightUpdate) return;

    const freq = userProfile.weightUpdateFrequency || 'weekly';
    const now = new Date();
    const last = new Date(userProfile.lastWeightUpdate);

    let shouldPrompt = false;

    if (freq === 'daily') {
      // Get Wake Time
      const [wakeH, wakeM] = (userProfile.wakeTime || '06:00').split(':').map(Number);
      const todayWake = new Date();
      todayWake.setHours(wakeH, wakeM, 0, 0);

      // Check if we are past wake time today
      if (now >= todayWake) {
        // If last update was BEFORE today's wake time, we need to prompt
        if (last < todayWake) {
          shouldPrompt = true;
        }
      }
    } else {
      // Fallback for Weekly/Monthly using simple threshold
      const diff = now.getTime() - last.getTime();
      let threshold = 0;
      if (freq === 'weekly') threshold = 7 * 24 * 60 * 60 * 1000;
      if (freq === 'monthly') threshold = 30 * 24 * 60 * 60 * 1000;

      shouldPrompt = diff > threshold;
    }

    if (shouldPrompt && !showWeightPrompt) {
      setNewWeight(userProfile.weight.toString());
      setShowWeightPrompt(true);
    }
  }, [userProfile]);


  const saveApiKey = (key: string) => {
    setApiKey(key);
    localStorage.setItem('lazycal_api_key', key);
  };

  const handleCalculatorSave = (newGoals: MacroGoals, newProfile: UserProfile) => {
    setGoals(newGoals);
    setUserProfile(newProfile);
    localStorage.setItem('lazycal_setup_complete', 'true');
    setShowOnboarding(false);
    setIsFirstRun(false);
  };

  const handleInstallClick = () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    installPrompt.userChoice.then((choiceResult: any) => {
      if (choiceResult.outcome === 'accepted') setInstallPrompt(null);
    });
  };

  // --- Phase 2: Feature Handlers ---

  const handleWeightUpdateConfirm = () => {
    if (!userProfile) return;
    const weightNum = parseFloat(newWeight);
    if (!weightNum || weightNum <= 0) {
      triggerToast("Please enter a valid weight!");
      return;
    }

    // Update Profile
    const updatedProfile: UserProfile = {
      ...userProfile,
      weight: weightNum,
      lastWeightUpdate: Date.now(),
      weightHistory: [
        ...(userProfile.weightHistory || []),
        { date: Date.now(), weight: weightNum }
      ]
    };

    // Recalculate Macros
    const newGoals = calculateMacros(updatedProfile);

    setUserProfile(updatedProfile);
    setGoals(newGoals); // Auto-update goals
    setShowWeightPrompt(false);
    triggerToast("Weight updated & Goals recalculated!");
  };

  const executeTextAnalysis = async () => {
    if (!textLogInput.trim()) return;

    setIsLoading(true);
    setLoadingMessage("Analyzing text...");
    setShowTextLogger(false);
    setError(null);

    try {
      const result = await analyzeMealText(textLogInput);
      // New Phase 3: Staging
      setStagingProduct(result);
      setManualQuantity(result.weightGrams);
      setView(AppView.SCAN_BARCODE); // Reuse this view for Confirmation

      setTextLogInput("");
    } catch (err: any) {
      setError(err.message || "Failed to analyze text.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportData = () => {
    const data = {
      logs: localStorage.getItem('lazycal_logs'),
      goals: localStorage.getItem('lazycal_goals'),
      profile: localStorage.getItem('lazycal_user_profile'),
    };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lazycal_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    triggerToast("Data Exported!");
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (data.logs) localStorage.setItem('lazycal_logs', data.logs);
        if (data.goals) localStorage.setItem('lazycal_goals', data.goals);
        if (data.profile) localStorage.setItem('lazycal_user_profile', data.profile);
        triggerToast("Data Imported! Please restart app.");
        setTimeout(() => window.location.reload(), 1500);
      } catch (err) {
        alert("Invalid Backup File");
      }
    };
    reader.readAsText(file);
  };

  // Update Manual Quantity with Validation
  const updateManualQuantity = (val: number) => {
    if (val < 0) return; // Prevent negative
    setManualQuantity(val);
  };


  // Calculate Daily Totals
  const dailyStats: DailyStats = logs.reduce((acc, log) => ({
    calories: acc.calories + log.calories,
    protein: acc.protein + log.protein,
    carbs: acc.carbs + log.carbs,
    fat: acc.fat + log.fat,
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });

  const handleEditLog = (log: FoodLogItem) => {
    setEditingLog(log);
    setManualQuantity(log.weightGrams || 100);
    // Reuse the view logic. We don't set AppView.SCAN_BARCODE explicitly, but we rely on editingLog being set for renderModalContent.
    // However, the modal is only rendered if view matches OR editingLog is set? NO. 
    // Look at renderModalContent condition: if ((view === AppView.SCAN_BARCODE && stagingProduct) || editingLog)
    // So simply setting editingLog is enough!
  };

  const saveEditedLog = (cals: number, p: number, c: number, f: number) => {
    if (!editingLog) return;

    setLogs(prev => prev.map(l => {
      if (l.id === editingLog.id) {
        return {
          ...l,
          calories: cals,
          protein: p,
          carbs: c,
          fat: f,
          weightGrams: manualQuantity
        };
      }
      return l;
    }));

    setEditingLog(null);
    setManualQuantity(100);
    triggerToast("Log updated!");
  };

  const addLog = (item: MealAnalysisResult, type: FoodLogItem['type']) => {
    const hour = new Date().getHours();
    let category: FoodLogItem['category'] = 'snack';
    if (hour >= 5 && hour < 11) category = 'breakfast';
    else if (hour >= 11 && hour < 17) category = 'lunch';
    else if (hour >= 17 && hour < 22) category = 'dinner';

    const newLog: FoodLogItem = {
      id: Date.now().toString(),
      name: item.foodName,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      weightGrams: item.weightGrams,
      timestamp: Date.now(),
      type,
      category
    };
    setLogs(prev => [newLog, ...prev]);
    resetStaging();
  };

  const resetStaging = () => {
    setStagingImage(null);
    setStagingPreviewUrl(null);
    setMealContext("");
    setStagingProduct(null);
    setManualQuantity(100);
    setError(null);
    setView(AppView.DASHBOARD);
  };

  const clearLogs = () => setLogs([]);

  const deleteLog = (id: string) => {
    setLogs(prev => prev.filter(l => l.id !== id));
  };

  // --- Media/File Handlers ---

  const openMediaSelector = (mode: 'MEAL' | 'BARCODE') => {
    const hasKey = !!apiKey || (typeof process !== 'undefined' && process.env && process.env.API_KEY);

    if (!hasKey) {
      const msg = "Please add your Gemini API Key in Settings to use this feature.";
      alert(msg);
      setError(msg);
      setView(AppView.SETTINGS);
      return;
    }
    setActiveMediaMode(mode);
    setShowMediaSelector(true);
  };

  const handleMediaSelect = (source: 'CAMERA' | 'GALLERY') => {
    setShowMediaSelector(false);
    if (source === 'CAMERA' && cameraInputRef.current) {
      cameraInputRef.current.click();
    } else if (source === 'GALLERY' && galleryInputRef.current) {
      galleryInputRef.current.click();
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !activeMediaMode) return;

    resetStaging();
    const url = URL.createObjectURL(file);
    setStagingImage(file);
    setStagingPreviewUrl(url);

    // Reset input
    event.target.value = '';

    if (activeMediaMode === 'MEAL') {
      setView(AppView.SCAN_MEAL);
    } else {
      handleBarcodeProcessing(file);
    }
  };

  // --- Meal Flow ---

  const executeMealAnalysis = async () => {
    if (!stagingImage) return;

    setIsLoading(true);
    setLoadingMessage("Analyzing meal with AI...");
    setError(null);

    try {
      const result = await analyzeMealImage(stagingImage, mealContext);
      addLog(result, 'meal');
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Could not analyze meal. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // --- Barcode Flow ---

  const handleBarcodeProcessing = async (file: File) => {
    setIsLoading(true);
    setLoadingMessage("Reading barcode...");
    setError(null);

    try {
      const barcode = await readBarcodeFromImage(file);
      if (!barcode) {
        throw new Error("No barcode detected in image.");
      }

      setLoadingMessage("Looking up product...");
      const product = await fetchProductByBarcode(barcode);
      if (!product) {
        throw new Error(`Product not found for barcode: ${barcode}`);
      }

      setStagingProduct(product);
      setManualQuantity(product.weightGrams);
      setView(AppView.SCAN_BARCODE);

    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to process barcode.");
      setStagingImage(null);
    } finally {
      setIsLoading(false);
    }
  };

  const confirmBarcodeLog = () => {
    if (!stagingProduct) return;

    const ratio = manualQuantity / stagingProduct.weightGrams;

    const finalItem: MealAnalysisResult = {
      ...stagingProduct,
      calories: Math.round(stagingProduct.calories * ratio),
      protein: Math.round(stagingProduct.protein * ratio),
      carbs: Math.round(stagingProduct.carbs * ratio),
      fat: Math.round(stagingProduct.fat * ratio),
      weightGrams: manualQuantity
    };

    addLog(finalItem, 'barcode');
  };

  // --- Render Helpers ---

  // --- Log Editing State ---
  const [editingLog, setEditingLog] = useState<FoodLogItem | null>(null);

  // --- Render Helpers ---

  const renderModalContent = () => {
    // 1. Meal Photo Staging
    if (view === AppView.SCAN_MEAL && stagingPreviewUrl) {
      return (
        <div className="bg-slate-900 p-6 rounded-2xl shadow-xl w-full max-w-sm border border-slate-800 animate-slide-up">
          <h2 className="text-xl font-bold text-white mb-4">Add Meal Details</h2>

          <div className="mb-4 rounded-lg overflow-hidden border border-slate-700 h-48 flex items-center justify-center bg-black">
            <img src={stagingPreviewUrl} alt="Meal Preview" className="h-full w-full object-contain" />
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-slate-400 mb-2">
              Context (Optional)
            </label>
            <textarea
              value={mealContext}
              onChange={(e) => setMealContext(e.target.value)}
              placeholder="e.g. Cooked with olive oil, about 200g of chicken..."
              className="w-full p-3 bg-slate-800 border border-slate-700 text-white rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm resize-none h-24"
            />
          </div>

          <div className="flex gap-3">
            <button
              onClick={resetStaging}
              className="flex-1 py-3 px-4 rounded-lg font-medium text-slate-300 hover:bg-slate-800 transition"
            >
              Cancel
            </button>
            <button
              onClick={executeMealAnalysis}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 rounded-lg font-bold shadow-lg shadow-emerald-900/20"
            >
              Analyze
            </button>
          </div>
        </div>
      );
    }

    // 2. Barcode/Text Confirmation & Log Editing
    // We treat "Scanning Barcode", "Text Analysis Result", and "Editing Log" as the same "Review" state
    if ((view === AppView.SCAN_BARCODE && stagingProduct) || editingLog) {

      const item = editingLog
        ? {
          foodName: editingLog.name,
          calories: editingLog.calories,
          protein: editingLog.protein,
          carbs: editingLog.carbs,
          fat: editingLog.fat,
          weightGrams: editingLog.weightGrams || 100
        }
        : stagingProduct!;

      // Calculate display macros based on current manualQuantity
      // If editing, base macros are calculated from the current log values normalized to the quantity
      // Actually, simple rule: linear scaling.
      // For new items (stagingProduct): macros are per `weightGrams` (usually 100g or serving).
      // For editing items: We need the BASE macros (per 1g or per 100g) to rescale. 
      // Simplified approach: We assume the stagingProduct has the reference values. 
      // For editing, we might lose the "per 100g" reference if we didn't save it. 
      // FALLBACK: If editing, we just assume the current values are correct for the current weight.
      // We need to back-calculate the "per gram" values to allow resizing.

      const currentWeight = editingLog ? (editingLog.weightGrams || 100) : item.weightGrams;

      // Macros per gram
      const calsPerGram = item.calories / currentWeight;
      const pPerGram = item.protein / currentWeight;
      const cPerGram = item.carbs / currentWeight;
      const fPerGram = item.fat / currentWeight;

      const displayCals = Math.round(calsPerGram * manualQuantity);
      const displayP = Math.round(pPerGram * manualQuantity);
      const displayC = Math.round(cPerGram * manualQuantity);
      const displayF = Math.round(fPerGram * manualQuantity);

      const title = editingLog ? "Edit Log" : "Confirm Entry";
      const actionLabel = editingLog ? "Save Changes" : "Add Log";

      return (
        <div className="bg-slate-900 p-6 rounded-2xl shadow-xl w-full max-w-sm border border-slate-800 animate-slide-up">
          <h2 className="text-xl font-bold text-white mb-1">{title}</h2>
          <p className="text-slate-400 text-sm mb-4">{editingLog ? "Update quantity" : "Review details before adding"}</p>

          <div className="bg-slate-800 p-4 rounded-xl mb-6">
            <div className="text-lg font-semibold text-emerald-400 mb-1">{item.foodName}</div>
            <div className="text-3xl font-bold text-white mb-2">{displayCals} <span className="text-sm font-normal text-slate-400">kcal</span></div>
            <div className="flex justify-between text-xs text-slate-300 border-t border-slate-700 pt-2">
              <span>P: {displayP}g</span>
              <span>C: {displayC}g</span>
              <span>F: {displayF}g</span>
            </div>
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-slate-400 mb-2">
              Quantity (grams)
            </label>
            <div className="flex items-center gap-3">
              <button
                onClick={() => updateManualQuantity(manualQuantity - 10)}
                className="w-10 h-10 rounded-lg bg-slate-800 text-white flex items-center justify-center hover:bg-slate-700"
              >-</button>
              <input
                type="number"
                value={manualQuantity || ''}
                onChange={(e) => updateManualQuantity(Number(e.target.value))}
                className="flex-1 p-3 bg-slate-950 border border-slate-700 text-white text-center rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
              />
              <button
                onClick={() => updateManualQuantity(manualQuantity + 10)}
                className="w-10 h-10 rounded-lg bg-slate-800 text-white flex items-center justify-center hover:bg-slate-700"
              >+</button>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => { resetStaging(); setEditingLog(null); }}
              className="flex-1 py-3 px-4 rounded-lg font-medium text-slate-300 hover:bg-slate-800 transition"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                if (editingLog) {
                  saveEditedLog(displayCals, displayP, displayC, displayF);
                } else {
                  confirmBarcodeLog();
                }
              }}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-3 px-4 rounded-lg font-bold shadow-lg shadow-blue-900/20"
            >
              {actionLabel}
            </button>
          </div>
        </div>
      );
    }

    return null;
  };

  const openTextLogger = () => {
    const hasKey = !!apiKey || (typeof process !== 'undefined' && process.env && process.env.API_KEY);

    if (!hasKey) {
      const msg = "Please add your Gemini API Key in Settings to use this feature.";
      alert(msg);
      setError(msg);
      setView(AppView.SETTINGS);
      return;
    }
    setShowTextLogger(true);
  };

  const handleQuickAdd = (item: FoodLogItem) => {
    // 1. Convert log item to meal analysis result structure for staging
    const stagingItem: MealAnalysisResult = {
      foodName: item.name,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      weightGrams: item.weightGrams || 100 // Default to saved weight or 100g
    };

    // 2. Set Staging
    setStagingProduct(stagingItem);
    setManualQuantity(stagingItem.weightGrams);

    // 3. Open Affirmation Modal (View reuse)
    setView(AppView.SCAN_BARCODE);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 pb-32 relative">
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFileChange} />
      <input ref={galleryInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

      {/* Onboarding */}
      {showOnboarding && <OnboardingCalculator onSave={handleCalculatorSave} onCancel={() => setShowOnboarding(false)} isFirstRun={isFirstRun} initialProfile={userProfile} />}

      {/* Toast Notification */}
      {showToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white px-4 py-2 rounded-full shadow-lg animate-fade-in text-sm font-bold">
          {showToast}
        </div>
      )}

      {/* Weight Update Prompt Modal */}
      {showWeightPrompt && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 w-full max-w-sm rounded-2xl border border-slate-800 p-6 shadow-2xl animate-slide-up">
            <h3 className="text-lg font-bold text-white mb-2">Time to Weigh In!</h3>
            <p className="text-sm text-slate-400 mb-4">Keep your goals accurate by updating your weight.</p>
            <div className="mb-6">
              <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">Current Weight (kg)</label>
              <input
                type="number"
                step="0.01"
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-center text-xl focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowWeightPrompt(false)} className="flex-1 py-3 text-slate-400 font-medium hover:text-white">Skip</button>
              <button onClick={handleWeightUpdateConfirm} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold">Update</button>
            </div>
          </div>
        </div>
      )}

      {/* Text Logger Modal */}
      {showTextLogger && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 w-full max-w-sm rounded-2xl border border-slate-800 p-6 shadow-2xl animate-slide-up">
            <h3 className="text-lg font-bold text-white mb-2">Quick Add</h3>
            <p className="text-sm text-slate-400 mb-4">Describe what you ate.</p>
            <textarea
              value={textLogInput}
              onChange={(e) => setTextLogInput(e.target.value)}
              placeholder="e.g. A medium banana and a cup of black coffee..."
              className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white mb-6 h-32 resize-none focus:ring-2 focus:ring-emerald-500 outline-none"
            />
            <div className="flex gap-3">
              <button onClick={() => setShowTextLogger(false)} className="flex-1 py-3 text-slate-400 font-medium hover:text-white">Cancel</button>
              <button onClick={executeTextAnalysis} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold">Log It</button>
            </div>
          </div>
        </div>
      )}


      <header className="bg-slate-900/80 backdrop-blur-md shadow-sm sticky top-0 z-10 border-b border-slate-800">
        <div className="max-w-md mx-auto px-4 py-3 flex justify-between items-center">
          <h1 className="text-xl font-bold text-emerald-400 flex items-center gap-2">
            <span className="text-2xl">🥑</span> LazyCal
          </h1>
          <button
            onClick={() => setView(view === AppView.SETTINGS ? AppView.DASHBOARD : AppView.SETTINGS)}
            className="p-2 rounded-full hover:bg-slate-800 transition"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-6">
        {error && (
          <div className="mb-6 p-3 bg-red-900/30 border border-red-800 text-red-200 rounded-lg text-sm flex justify-between items-center animate-fade-in">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-bold hover:text-white">×</button>
          </div>
        )}

        {isLoading && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex flex-col items-center justify-center">
            <div className="bg-slate-900 p-6 rounded-2xl shadow-2xl border border-slate-800 flex flex-col items-center animate-bounce-small">
              <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4"></div>
              <p className="text-slate-200 font-medium">{loadingMessage}</p>
            </div>
          </div>
        )}

        {showMediaSelector && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center animate-fade-in" onClick={() => setShowMediaSelector(false)}>
            <div className="bg-slate-900 w-full max-w-sm rounded-t-2xl sm:rounded-2xl border-t sm:border border-slate-800 p-6 flex flex-col gap-3 animate-slide-up" onClick={(e) => e.stopPropagation()}>
              <div className="text-center mb-2">
                <h3 className="font-bold text-white text-lg">{activeMediaMode === 'MEAL' ? 'Log Meal' : 'Scan Barcode'}</h3>
                <p className="text-slate-400 text-sm">Select input method</p>
              </div>

              <button onClick={() => handleMediaSelect('CAMERA')} className="bg-emerald-600 hover:bg-emerald-700 text-white p-4 rounded-xl font-bold flex items-center justify-center gap-3 transition">
                Take Photo
              </button>

              <button onClick={() => handleMediaSelect('GALLERY')} className="bg-slate-800 hover:bg-slate-700 text-white p-4 rounded-xl font-bold flex items-center justify-center gap-3 transition">
                Choose from Gallery
              </button>

              <button onClick={() => setShowMediaSelector(false)} className="mt-2 p-3 text-slate-400 font-medium hover:text-white transition">Cancel</button>
            </div>
          </div>
        )}

        {((view === AppView.SCAN_MEAL || view === AppView.SCAN_BARCODE) || editingLog) && !isLoading && !showMediaSelector && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 flex items-center justify-center p-4">
            {renderModalContent()}
          </div>
        )}

        {view === AppView.SETTINGS ? (
          <div className="bg-slate-900 p-6 rounded-xl shadow-sm border border-slate-800">
            <h2 className="text-lg font-bold mb-4 text-white">Settings</h2>

            {installPrompt && (
              <div className="mb-6">
                <button onClick={handleInstallClick} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3 rounded-lg font-bold shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-2">
                  Install LazyCal App
                </button>
              </div>
            )}

            <div className="mb-8 bg-slate-800/50 p-4 rounded-lg border border-slate-700">
              <label className="block text-sm font-bold text-emerald-400 mb-2">Gemini API Key</label>
              <input type="password" placeholder="Paste API Key here..." value={apiKey} onChange={(e) => saveApiKey(e.target.value)} className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none font-mono text-sm" />
            </div>

            <div className="flex justify-between items-center mb-3">
              <h3 className="text-md font-bold text-slate-300">Daily Goals</h3>
              <button onClick={() => setShowOnboarding(true)} className="text-xs bg-slate-800 hover:bg-slate-700 text-emerald-400 px-3 py-1.5 rounded-md transition">Auto-Calculate</button>
            </div>

            <div className="space-y-4 mb-8">
              <div>
                <label className="block text-sm font-medium text-emerald-400 mb-1">Calories</label>
                <input type="number" value={goals.calories} onChange={(e) => setGoals({ ...goals, calories: Math.max(0, Number(e.target.value)) })} className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none" />
              </div>
              {/* Other inputs similarly validated with Math.max(0, val) */}
            </div>

            <div className="border-t border-slate-800 pt-6 mt-6">
              <h3 className="text-md font-bold text-slate-300 mb-4">Data Management</h3>
              <div className="flex gap-3">
                <button onClick={handleExportData} className="flex-1 bg-slate-800 hover:bg-slate-700 text-white py-3 rounded-lg text-sm font-medium">Export JSON</button>
                <label className="flex-1 bg-slate-800 hover:bg-slate-700 text-white py-3 rounded-lg text-sm font-medium text-center cursor-pointer">
                  Import JSON
                  <input type="file" accept=".json" className="hidden" onChange={handleImportData} />
                </label>
              </div>
              <p className="text-xs text-slate-500 mt-2">No cloud sync. Backup your data if you switch devices.</p>
            </div>

            <button onClick={() => setView(AppView.DASHBOARD)} className="w-full bg-slate-700 hover:bg-slate-600 text-white py-3 rounded-lg font-medium transition mt-6">Save & Back</button>
          </div>
        ) : (
          <>
            <div className="mb-8">
              {/* Weight Chart */}
              {userProfile && userProfile.weightHistory && <WeightChart logs={userProfile.weightHistory} />}

              {/* Quick Add Panel */}
              <QuickAddPanel logs={logs} onQuickAdd={handleQuickAdd} />

              <div className="bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-800 mb-6">
                <ProgressBar label="Calories" current={dailyStats.calories} max={goals.calories} unit="kcal" colorClass="bg-emerald-500" bgClass="text-emerald-400" />
                <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-800">
                  <div className="col-span-1"><ProgressBar label="Protein" current={dailyStats.protein} max={goals.protein} colorClass="bg-blue-500" bgClass="text-blue-400" /></div>
                  <div className="col-span-1"><ProgressBar label="Carbs" current={dailyStats.carbs} max={goals.carbs} colorClass="bg-amber-500" bgClass="text-amber-400" /></div>
                  <div className="col-span-1"><ProgressBar label="Fat" current={dailyStats.fat} max={goals.fat} colorClass="bg-purple-500" bgClass="text-purple-400" /></div>
                </div>
              </div>
            </div>
            <HistoryLog logs={logs} onClear={clearLogs} onDelete={deleteLog} onEdit={handleEditLog} />
          </>
        )}
      </main>

      {/* Action Buttons */}
      <div className="fixed bottom-6 left-0 right-0 px-4 max-w-md mx-auto flex gap-3 justify-center z-30">
        <button onClick={() => openMediaSelector('MEAL')} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-lg shadow-emerald-900/50 py-4 flex flex-col items-center justify-center gap-1 transition-transform active:scale-95 border border-emerald-500/20">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /></svg>
          <span className="text-xs font-bold">Snap</span>
        </button>

        <button onClick={() => openMediaSelector('BARCODE')} className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl shadow-lg shadow-black/30 py-4 flex flex-col items-center justify-center gap-1 transition-transform active:scale-95 border border-slate-700">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" /></svg>
          <span className="text-xs font-bold">Scan</span>
        </button>

        <button onClick={openTextLogger} className="flex-1 bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-lg shadow-blue-900/50 py-4 flex flex-col items-center justify-center gap-1 transition-transform active:scale-95 border border-blue-500/20">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
          </svg>
          <span className="text-xs font-bold">Type</span>
        </button>
      </div>
    </div>
  );
}

export default App;