import React, { useState, useEffect, useRef } from 'react';
import { AppView, FoodLogItem, MealAnalysisResult, MacroGoals, DailyStats, UserProfile } from './types';
import ProgressBar from './components/ProgressBar';
import HistoryLog from './components/HistoryLog';
import OnboardingCalculator from './components/OnboardingCalculator';
import WeightChart from './components/WeightChart';
import QuickAddPanel from './components/QuickAddPanel';
import { analyzeMealImage, analyzeMealText, readBarcodeFromImage } from './services/geminiService';
import { fetchProductByBarcode } from './services/foodService';
import { calculateMacros } from './services/calculatorService';

import { AdMob, AdMobInitializationOptions } from '@capacitor-community/admob';
import { getCreditBalance, deductCredit, addCredits } from './services/creditService';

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
  const [credits, setCredits] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingMessage, setLoadingMessage] = useState<string>("Analyzing...");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Initialize Credits
    setCredits(getCreditBalance());

    // Initialize AdMob
    AdMob.initialize({
      requestTrackingAuthorization: true,
      testingDevices: ['YOUR_TEST_DEVICE_ID'], // TODO: Add real device ID for testing if needed
      initializeForTesting: true,
    }).catch(err => console.error("AdMob Init Failed", err));
  }, []);

  // --- SWIPE HANDLERS ---
  const [touchStart, setTouchStart] = useState<{ x: number, y: number } | null>(null);
  const [touchEnd, setTouchEnd] = useState<{ x: number, y: number } | null>(null);
  const minSwipeDistance = 50;

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null);
    setTouchStart({
      x: e.targetTouches[0].clientX,
      y: e.targetTouches[0].clientY
    });
  };
  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd({
      x: e.targetTouches[0].clientX,
      y: e.targetTouches[0].clientY
    });
  };
  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distanceX = touchStart.x - touchEnd.x;
    const distanceY = touchStart.y - touchEnd.y;

    // Check if horizontal swipe is dominant and distinct
    const isHorizontalSwipe = Math.abs(distanceX) > Math.abs(distanceY);
    const isLeftSwipe = distanceX > minSwipeDistance;
    const isRightSwipe = distanceX < -minSwipeDistance;

    if (isHorizontalSwipe) {
      if (isLeftSwipe) handleDateChange(1);
      else if (isRightSwipe) handleDateChange(-1);
    }
  };

  // --- FAB STATE ---
  const [fabOpen, setFabOpen] = useState(false);

  // --- UI States ---
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [isFirstRun, setIsFirstRun] = useState<boolean>(false);
  const [showQuickAdd, setShowQuickAdd] = useState<boolean>(false);
  const [selectedDate, setSelectedDate] = useState<number>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  });

  // --- Phase 2: Feature States ---
  const [showWeightPrompt, setShowWeightPrompt] = useState<boolean>(false);
  const [newWeight, setNewWeight] = useState<string>("");
  const [showTextLogger, setShowTextLogger] = useState<boolean>(false);
  const [textLogInput, setTextLogInput] = useState<string>("");

  // --- Install Prompt State ---
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  // --- Staging States ---
  const [stagingImage, setStagingImage] = useState<File | null>(null);
  const [stagingPreviewUrl, setStagingPreviewUrl] = useState<string | null>(null);
  const [mealContext, setMealContext] = useState<string>("");
  const [stagingProduct, setStagingProduct] = useState<MealAnalysisResult | null>(null);
  const [manualQuantity, setManualQuantity] = useState<number>(100);
  const [selectedCategory, setSelectedCategory] = useState<FoodLogItem['category']>('snack');
  // --- Credit Logic ---
  const [showAdModal, setShowAdModal] = useState<boolean>(false);

  const attemptAction = (action: () => void) => {
    // If user has API Key, they bypass credit system
    if (apiKey || (typeof process !== 'undefined' && process.env && process.env.API_KEY)) {
      action();
      return;
    }

    // Check credits
    if (credits > 0) {
      if (deductCredit()) {
        setCredits(getCreditBalance()); // Update UI
        action();
      }
    } else {
      setShowAdModal(true);
    }
  };

  const handleWatchAd = async () => {
    try {
      // Reward Ad Logic
      await AdMob.prepareRewardVideoAd({
        adId: 'ca-app-pub-3940256099942544/5224354917', // Test ID
      });
      const rewardItem = await AdMob.showRewardVideoAd();

      // On Success
      addCredits(5);
      setCredits(getCreditBalance());
      setShowAdModal(false);
      alert("You earned 5 credits!");
    } catch (e) {
      console.error("Ad Failed", e);
      alert("Ad failed to load. Please try again.");
    }
  };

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

    let parsedProfile: UserProfile | null = null;
    if (savedProfile) {
      try {
        parsedProfile = JSON.parse(savedProfile);
        setUserProfile(parsedProfile);
      } catch (e) { console.error(e); }
    }

    if (savedLogs) {
      try {
        const parsed = JSON.parse(savedLogs);
        setLogs(parsed);
      } catch (e) { console.error("Failed to parse logs", e); }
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
  useEffect(() => {
    if (!userProfile) return;
    if (newWeight === '') setNewWeight(userProfile.weight.toString());
    if (!userProfile.lastWeightUpdate) return;

    const freq = userProfile.weightUpdateFrequency || 'weekly';
    const now = new Date();
    const last = new Date(userProfile.lastWeightUpdate);
    let shouldPrompt = false;

    if (freq === 'daily') {
      const [wakeH, wakeM] = (userProfile.wakeTime || '06:00').split(':').map(Number);
      const todayWake = new Date();
      todayWake.setHours(wakeH, wakeM, 0, 0);
      if (now >= todayWake) {
        if (last < todayWake) shouldPrompt = true;
      }
    } else {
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

  // --- Helpers ---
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

  const resetStaging = () => {
    setStagingImage(null);
    setStagingPreviewUrl(null);
    setMealContext("");
    setStagingProduct(null);
    setManualQuantity(100);
    setError(null);
    setView(AppView.DASHBOARD);
    setEditingLog(null);
  };

  const handleWeightUpdateConfirm = () => {
    if (!userProfile) return;
    const weightNum = parseFloat(newWeight);
    if (!weightNum || weightNum <= 0) {
      triggerToast("Please enter a valid weight!");
      return;
    }
    const updatedProfile: UserProfile = {
      ...userProfile,
      weight: weightNum,
      lastWeightUpdate: Date.now(),
      weightHistory: [
        ...(userProfile.weightHistory || []),
        { date: Date.now(), weight: weightNum }
      ]
    };
    const newGoals = calculateMacros(updatedProfile);
    setUserProfile(updatedProfile);
    setGoals(newGoals);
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
      setStagingProduct(result);
      setManualQuantity(result.weightGrams);
      // Auto-categorize
      const hour = new Date().getHours();
      let cat: FoodLogItem['category'] = 'snack';
      if (hour >= 5 && hour < 11) cat = 'breakfast';
      else if (hour >= 11 && hour < 17) cat = 'lunch';
      else if (hour >= 17 && hour < 22) cat = 'dinner';
      setSelectedCategory(cat);

      setView(AppView.SCAN_BARCODE);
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

  const updateManualQuantity = (val: number) => {
    if (val < 0) return;
    setManualQuantity(val);
  };

  // --- Date Navigation ---
  const handleDateChange = (offset: number) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() + offset);

    // Prevent going to future if it's strictly greater than today
    if (newDate.getTime() > today.getTime()) return;

    setSelectedDate(newDate.getTime());
  };

  const setSpecificDate = (val: string) => {
    const [y, m, d] = val.split('-').map(Number);
    const newDate = new Date(y, m - 1, d);
    newDate.setHours(0, 0, 0, 0);
    if (newDate.getTime() > new Date().setHours(0, 0, 0, 0)) return;
    setSelectedDate(newDate.getTime());
  };

  const getHeaderDate = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (selectedDate === today.getTime()) return "Today";
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (selectedDate === yesterday.getTime()) return "Yesterday";
    return new Date(selectedDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  // Filter logs for selected Date
  const currentDayLogs = logs.filter(l => {
    const logDate = new Date(l.timestamp);
    logDate.setHours(0, 0, 0, 0);
    return logDate.getTime() === selectedDate;
  });

  const dailyStats: DailyStats = currentDayLogs.reduce((acc, log) => ({
    calories: acc.calories + log.calories,
    protein: acc.protein + log.protein,
    carbs: acc.carbs + log.carbs,
    fat: acc.fat + log.fat,
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });


  // --- CRUD Operations ---
  const addLog = (item: MealAnalysisResult, type: FoodLogItem['type']) => {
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
      category: selectedCategory
    };
    setLogs(prev => [newLog, ...prev]);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    setSelectedDate(today.getTime());
    resetStaging();
  };

  const handleEditLog = (log: FoodLogItem) => {
    setEditingLog(log);
    setManualQuantity(log.weightGrams || 100);
    setSelectedCategory(log.category || 'snack');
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
          weightGrams: manualQuantity,
          category: selectedCategory
        };
      }
      return l;
    }));
    setEditingLog(null);
    setManualQuantity(100);
    triggerToast("Log updated!");
  };

  const clearCurrentDayLogs = () => {
    setLogs(prev => prev.filter(l => {
      const logDate = new Date(l.timestamp);
      logDate.setHours(0, 0, 0, 0);
      return logDate.getTime() !== selectedDate;
    }));
  };

  const deleteLog = (id: string) => {
    setLogs(prev => prev.filter(l => l.id !== id));
  };

  const handleQuickAdd = (item: FoodLogItem) => {
    const stagingItem: MealAnalysisResult = {
      foodName: item.name,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      weightGrams: item.weightGrams || 100
    };
    setStagingProduct(stagingItem);
    setManualQuantity(stagingItem.weightGrams);
    setSelectedCategory(item.category || 'snack');
    setView(AppView.SCAN_BARCODE);
    setShowQuickAdd(false);
  };

  // --- Media/File Handlers ---
  const openMediaSelector = (mode: 'MEAL' | 'BARCODE') => {
    const hasKey = !!apiKey || (typeof process !== 'undefined' && process.env && process.env.API_KEY);
    if (!hasKey) {
      alert("Please add your Gemini API Key in Settings.");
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

  const handleBarcodeProcessing = async (file: File) => {
    attemptAction(async () => {
      setIsLoading(true);
      setLoadingMessage("Analyzing barcode with Gemini...");
      setError(null);
      try {
        const barcode = await readBarcodeFromImage(file);
        if (!barcode) throw new Error("Gemini could not find a barcode in this image.");

        setLoadingMessage(`Found Barcode: ${barcode}. Looking up...`);
        const product = await fetchProductByBarcode(barcode);
        if (!product) throw new Error(`Product not found for barcode: ${barcode}`);

        setStagingProduct(product);
        setManualQuantity(product.weightGrams);
        setView(AppView.SCAN_BARCODE); // Re-use this view for the result
      } catch (err: any) {
        console.error(err);
        setError(err.message || "Failed to process barcode.");
        setStagingImage(null);
      } finally {
        setIsLoading(false);
      }
    });
  };


  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !activeMediaMode) return;
    resetStaging();
    const url = URL.createObjectURL(file);
    setStagingImage(file);
    setStagingPreviewUrl(url);
    event.target.value = '';

    const hour = new Date().getHours();
    let cat: FoodLogItem['category'] = 'snack';
    if (hour >= 5 && hour < 11) cat = 'breakfast';
    else if (hour >= 11 && hour < 17) cat = 'lunch';
    else if (hour >= 17 && hour < 22) cat = 'dinner';
    setSelectedCategory(cat);

    // Use the same preview flow for both Meal and Barcode
    if (activeMediaMode === 'MEAL' || activeMediaMode === 'BARCODE') {
      setView(AppView.SCAN_MEAL);
    }
  };

  // Wrapper for FAB Gallery
  const handleImageUpload = (file: File) => {
    setActiveMediaMode('MEAL');
    // Construct a synthetic event or call logic directly
    // Easier to just duplicate the logic slightly or break it out, but for now reuse
    resetStaging();
    const url = URL.createObjectURL(file);
    setStagingImage(file);
    setStagingPreviewUrl(url);

    const hour = new Date().getHours();
    let cat: FoodLogItem['category'] = 'snack';
    if (hour >= 5 && hour < 11) cat = 'breakfast';
    else if (hour >= 11 && hour < 17) cat = 'lunch';
    else if (hour >= 17 && hour < 22) cat = 'dinner';
    setSelectedCategory(cat);

    setView(AppView.SCAN_MEAL);
  };

  const executeMealAnalysis = async () => {
    if (!stagingImage) return;

    attemptAction(async () => {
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
    });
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

  const openTextLogger = () => {
    const hasKey = !!apiKey || (typeof process !== 'undefined' && process.env && process.env.API_KEY);
    if (!hasKey) {
      alert("Please add your Gemini API Key in Settings.");
      setView(AppView.SETTINGS);
      return;
    }
    setShowTextLogger(true);
  };

  // --- Render Modals ---
  const renderModalContent = () => {
    if (view === AppView.SCAN_MEAL && stagingPreviewUrl) {
      return (
        <div className="bg-slate-900 p-6 rounded-2xl shadow-xl w-full max-w-sm border border-slate-800 animate-slide-up">
          <h2 className="text-xl font-bold text-white mb-4">Add Meal Details</h2>
          <div className="mb-4 rounded-lg overflow-hidden border border-slate-700 h-48 flex items-center justify-center bg-black">
            <img src={stagingPreviewUrl} alt="Meal Preview" className="h-full w-full object-contain" />
          </div>
          <div className="mb-6">
            <label className="block text-sm font-medium text-slate-400 mb-2">Context (Optional)</label>
            <textarea
              value={mealContext}
              onChange={(e) => setMealContext(e.target.value)}
              placeholder="e.g. Cooked with olive oil, about 200g of chicken..."
              className="w-full p-3 bg-slate-800 border border-slate-700 text-white rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm resize-none h-24"
            />
          </div>
          <div className="flex gap-3">
            <button onClick={resetStaging} className="flex-1 py-3 px-4 rounded-lg font-medium text-slate-300 hover:bg-slate-800 transition">Cancel</button>
            {activeMediaMode === 'BARCODE' ? (
              <button
                onClick={() => stagingImage && handleBarcodeProcessing(stagingImage)}
                className="flex-1 bg-amber-600 hover:bg-amber-700 text-white py-3 px-4 rounded-lg font-bold shadow-lg shadow-amber-900/20"
              >
                Scan Barcode
              </button>
            ) : (
              <button
                onClick={executeMealAnalysis}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 rounded-lg font-bold shadow-lg shadow-emerald-900/20"
              >
                Analyze Meal
              </button>
            )}
          </div>
        </div>
      );
    }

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

      const currentWeight = editingLog ? (editingLog.weightGrams || 100) : item.weightGrams;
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

          <div className="mb-4">
            <label className="block text-sm font-medium text-slate-400 mb-2">Category</label>
            <div className="flex bg-slate-800 p-1 rounded-lg">
              {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`flex-1 py-2 text-xs font-bold capitalize rounded-md transition ${selectedCategory === cat ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-slate-400 mb-2">Quantity (grams)</label>
            <div className="flex items-center gap-3">
              <button onClick={() => updateManualQuantity(manualQuantity - 10)} className="w-10 h-10 rounded-lg bg-slate-800 text-white flex items-center justify-center hover:bg-slate-700">-</button>
              <input type="number" value={manualQuantity || ''} onChange={(e) => updateManualQuantity(Number(e.target.value))} className="flex-1 p-3 bg-slate-950 border border-slate-700 text-white text-center rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none font-mono" />
              <button onClick={() => updateManualQuantity(manualQuantity + 10)} className="w-10 h-10 rounded-lg bg-slate-800 text-white flex items-center justify-center hover:bg-slate-700">+</button>
            </div>
          </div>

          <div className="flex gap-3">
            <button onClick={() => { resetStaging(); setEditingLog(null); }} className="flex-1 py-3 px-4 rounded-lg font-medium text-slate-300 hover:bg-slate-800 transition">Cancel</button>
            <button
              onClick={() => {
                if (editingLog) saveEditedLog(displayCals, displayP, displayC, displayF);
                else confirmBarcodeLog();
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

  return (
    <div
      className="min-h-screen bg-slate-950 text-slate-200 pb-32 relative overflow-hidden"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFileChange} />
      <input ref={galleryInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />

      {/* Onboarding & Modals */}
      {showOnboarding && <OnboardingCalculator onSave={handleCalculatorSave} onCancel={() => setShowOnboarding(false)} isFirstRun={isFirstRun} initialProfile={userProfile} />}
      {showQuickAdd && <QuickAddPanel logs={logs} onQuickAdd={handleQuickAdd} onClose={() => setShowQuickAdd(false)} />}

      {showToast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white px-4 py-2 rounded-full shadow-lg animate-fade-in text-sm font-bold">{showToast}</div>
      )}

      {showWeightPrompt && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 w-full max-w-sm rounded-2xl border border-slate-800 p-6 shadow-2xl animate-slide-up">
            <h3 className="text-lg font-bold text-white mb-2">Time to Weigh In!</h3>
            <p className="text-sm text-slate-400 mb-4">Keep your goals accurate by updating your weight.</p>
            <div className="mb-6">
              <label className="text-xs font-bold text-slate-500 uppercase mb-1 block">Current Weight (kg)</label>
              <input type="number" step="0.01" value={newWeight} onChange={(e) => setNewWeight(e.target.value)} className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-center text-xl focus:ring-2 focus:ring-emerald-500 outline-none" />
            </div>
            <div className="flex gap-3">
              <button onClick={() => setShowWeightPrompt(false)} className="flex-1 py-3 text-slate-400 font-medium hover:text-white">Skip</button>
              <button onClick={handleWeightUpdateConfirm} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold">Update</button>
            </div>
          </div>
        </div>
      )}

      {showAdModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 w-full max-w-sm rounded-2xl border border-slate-800 p-6 shadow-2xl animate-slide-up border-t-4 border-amber-500">
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 bg-amber-900/40 rounded-full flex items-center justify-center">
                <span className="text-3xl">⚡</span>
              </div>
            </div>
            <h3 className="text-lg font-bold text-center text-white mb-2">Out of Credits</h3>
            <p className="text-sm text-center text-slate-400 mb-6">You've used all your free AI analyzes for now. Watch a short video to refill your battery!</p>
            <div className="flex flex-col gap-3">
              <button onClick={handleWatchAd} className="w-full bg-amber-600 hover:bg-amber-700 text-white py-3 rounded-lg font-bold shadow-lg shadow-amber-900/20 flex items-center justify-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M2 6a2 2 0 012-2h6a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V6zM14.553 7.106A1 1 0 0014 8v4a1 1 0 00.553.894l2 1A1 1 0 0018 13V7a1 1 0 00-1.447-.894l-2 1z" />
                </svg>
                Watch Video (+5 Credits)
              </button>
              <button onClick={() => setShowAdModal(false)} className="w-full py-3 text-slate-500 font-medium hover:text-white">Maybe Later</button>
            </div>
          </div>
        </div>
      )}

      {showTextLogger && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 w-full max-w-sm rounded-2xl border border-slate-800 p-6 shadow-2xl animate-slide-up">
            <h3 className="text-lg font-bold text-white mb-2">Quick Add</h3>
            <p className="text-sm text-slate-400 mb-4">Describe what you ate.</p>
            <textarea value={textLogInput} onChange={(e) => setTextLogInput(e.target.value)} placeholder="e.g. A medium banana and a cup of black coffee..." className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white mb-6 h-32 resize-none focus:ring-2 focus:ring-emerald-500 outline-none" />
            <div className="flex gap-3">
              <button onClick={() => setShowTextLogger(false)} className="flex-1 py-3 text-slate-400 font-medium hover:text-white">Cancel</button>
              <button onClick={executeTextAnalysis} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold">Log It</button>
            </div>
          </div>
        </div>
      )}

      {/* HEADER */}
      {view === AppView.DASHBOARD && (
        <header className="bg-slate-900/80 backdrop-blur-md shadow-sm sticky top-0 z-10 border-b border-slate-800">
          <div className="max-w-md mx-auto px-4 py-3 flex justify-between items-center relative">

            {/* LEFT: Settings Icon */}
            <div className="flex items-center gap-3 z-20">
              <button onClick={() => setView(view === AppView.SETTINGS ? AppView.DASHBOARD : AppView.SETTINGS)} className="p-2 rounded-full hover:bg-slate-800 transition text-slate-400">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
              {/* Credit Counter */}
              {!apiKey && (
                <div className="flex items-center gap-1 bg-amber-900/30 px-2 py-1 rounded-lg border border-amber-800">
                  <span className="text-sm font-bold text-amber-400">⚡ {credits}</span>
                </div>
              )}
            </div>

            {/* CENTER: Date Display (Clickable) */}
            <div className="absolute inset-0 flex justify-center items-center pointer-events-none">
              <div className="relative pointer-events-auto">
                <span className="font-bold text-lg text-white select-none">{getHeaderDate()}</span>
                <input
                  type="date"
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  onChange={(e) => setSpecificDate(e.target.value)}
                  max={new Date().toISOString().split('T')[0]}
                />
              </div>
            </div>

            {/* RIGHT: Favorites */}
            <button onClick={() => setShowQuickAdd(true)} className="p-2 rounded-full hover:bg-slate-800 transition text-amber-400 z-20">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
            </button>
          </div>
        </header>
      )}

      {/* MAIN CONTENT */}
      <main className="max-w-md mx-auto px-4 py-6 z-0 mb-20">
        {error && (
          <div className="mb-6 p-3 bg-red-900/30 border border-red-800 text-red-200 rounded-lg text-sm flex justify-between items-center animate-fade-in">
            <span>{error}</span><button onClick={() => setError(null)} className="font-bold hover:text-white">×</button>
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
              <button onClick={() => handleMediaSelect('CAMERA')} className="bg-emerald-600 hover:bg-emerald-700 text-white p-4 rounded-xl font-bold flex items-center justify-center gap-3 transition">Take Photo</button>
              <button onClick={() => handleMediaSelect('GALLERY')} className="bg-slate-800 hover:bg-slate-700 text-white p-4 rounded-xl font-bold flex items-center justify-center gap-3 transition">Choose from Gallery</button>
              <button onClick={() => setShowMediaSelector(false)} className="mt-2 p-3 text-slate-400 font-medium hover:text-white transition">Cancel</button>
            </div>
          </div>
        )}

        {((view === AppView.SCAN_MEAL) || editingLog) && !isLoading && !showMediaSelector && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 flex items-center justify-center p-4">
            {renderModalContent()}
          </div>
        )}

        {/* Live Barcode Scanner View */}


        {/* Barcode Result Modal (Overlays Dashboard or Scanner if check logic allows) */}
        {view === AppView.SCAN_BARCODE && stagingProduct && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-40 flex items-center justify-center p-4">
            {renderModalContent()}
          </div>
        )}

        {view === AppView.SETTINGS && (
          <div className="bg-slate-900 p-6 rounded-xl shadow-sm border border-slate-800 animate-slide-up">
            <h2 className="text-lg font-bold mb-4 text-white">Settings</h2>
            <button onClick={() => { setShowOnboarding(true); setView(AppView.DASHBOARD); }} className="w-full bg-slate-800 text-slate-200 py-3 rounded-lg mb-4">Update Goals & Profile</button>

            <h3 className="text-sm font-bold text-slate-500 uppercase mb-2">Api Keys</h3>
            <div className="mb-4">
              <p className="text-xs text-slate-400 mb-2">Required for AI & Barcode features.</p>
              <input type="password" value={apiKey} onChange={(e) => saveApiKey(e.target.value)} placeholder="Gemini API Key" className="w-full p-3 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono text-sm" />
            </div>

            <h3 className="text-sm font-bold text-slate-500 uppercase mb-2">Data Management</h3>
            <div className="flex gap-2 mb-6">
              <button onClick={handleExportData} className="flex-1 bg-slate-800 py-2 rounded-lg text-sm text-slate-300">Export Backup</button>
              <label className="flex-1 bg-slate-800 py-2 rounded-lg text-sm text-slate-300 text-center cursor-pointer">
                Import Backup <input type="file" accept=".json" className="hidden" onChange={handleImportData} />
              </label>
            </div>

            {installPrompt && (
              <div className="mb-6 p-4 bg-emerald-900/20 border border-emerald-800 rounded-xl">
                <p className="text-emerald-400 text-sm mb-2 font-bold">Install App</p>
                <p className="text-slate-400 text-xs mb-3">Add to home screen for better experience.</p>
                <button onClick={handleInstallClick} className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-bold">Install</button>
              </div>
            )}

            <div className="text-center text-xs text-slate-600 mt-8">
              v0.6.0 • <button onClick={handleExportData} className="underline hover:text-slate-500">Backup</button>
            </div>
            <button onClick={() => setView(AppView.DASHBOARD)} className="mt-6 w-full py-3 bg-slate-800 text-white rounded-lg font-medium">Close</button>
          </div>
        )}

        {view === AppView.TEXT_INPUT && (
          <div className="animate-fade-in-up">
            <button onClick={() => setView(AppView.DASHBOARD)} className="mb-4 text-sm text-slate-400 hover:text-white flex items-center gap-1">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd" /></svg>
              Back to Dashboard
            </button>
            <div className="bg-slate-900 p-4 rounded-2xl border border-slate-800">
              <label className="block text-sm font-medium text-slate-400 mb-2">Describe what you ate</label>
              <textarea
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-white text-base h-32 focus:ring-2 focus:ring-indigo-500 outline-none mb-4"
                placeholder="e.g. 2 eggs and a slice of toast..."
                value={textLogInput}
                onChange={(e) => setTextLogInput(e.target.value)}
              />
              <button
                onClick={executeTextAnalysis}
                disabled={isLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white py-3 rounded-xl font-bold transition flex justify-center items-center gap-2"
              >
                {isLoading ? 'Analyzing...' : 'Analyze with AI'}
              </button>
            </div>
          </div>
        )}

        {view === AppView.DASHBOARD && (
          <div className="animate-fade-in">
            {/* 1. Macros (Top) */}
            <div className="bg-slate-900 p-5 rounded-2xl shadow-sm border border-slate-800 mb-6">
              <ProgressBar label="Calories" current={dailyStats.calories} max={goals.calories} unit="kcal" colorClass="bg-emerald-500" bgClass="text-emerald-400" />
              <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-slate-800">
                <div className="col-span-1"><ProgressBar label="Protein" current={dailyStats.protein} max={goals.protein} colorClass="bg-blue-500" bgClass="text-blue-400" /></div>
                <div className="col-span-1"><ProgressBar label="Carbs" current={dailyStats.carbs} max={goals.carbs} colorClass="bg-amber-500" bgClass="text-amber-400" /></div>
                <div className="col-span-1"><ProgressBar label="Fat" current={dailyStats.fat} max={goals.fat} colorClass="bg-purple-500" bgClass="text-purple-400" /></div>
              </div>
            </div>

            {/* 2. Weight Chart (Middle) */}
            {userProfile && userProfile.weightHistory && <WeightChart logs={userProfile.weightHistory} />}

            {/* 3. History Log (Bottom) - Filtered by date */}
            <HistoryLog logs={currentDayLogs} onClear={clearCurrentDayLogs} onDelete={deleteLog} onEdit={handleEditLog} />

            <div className="h-20"></div> {/* Bottom Spacer for FAB */}
          </div>
        )}
      </main>

      {/* --- FAB (Floating Action Button) --- */}
      {view === AppView.DASHBOARD && (
        <>
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center">

            {/* MENU ITEMS (Grid Layout - Tighter & Bigger) */}
            {fabOpen && (
              <div className="absolute bottom-20 grid grid-cols-2 gap-1 w-[320px] shadow-2xl rounded-2xl overflow-hidden animate-slide-up bg-slate-800 border border-slate-700">

                {/* 1. Barcode (Top Left) */}
                <div className="relative bg-slate-800 hover:bg-slate-700 h-24 flex flex-col items-center justify-center gap-2 active:bg-slate-600 transition border-r border-b border-slate-700 cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        handleBarcodeProcessing(file);
                        setFabOpen(false);
                      }
                    }}
                  />
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-amber-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 013.75 9.375v-4.5zM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 01-1.125-1.125v-4.5zM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0113.5 9.375v-4.5zM13.5 13.5h.75v.75h-.75v-.75zM13.5 19.5h.75v.75h-.75v-.75zM19.5 13.5h.75v.75h-.75v-.75zM19.5 19.5h.75v.75h-.75v-.75zM16.5 16.5h.75v.75h-.75v-.75z" />
                  </svg>
                  <span className="text-sm font-bold text-slate-200">Scan</span>
                </div>

                {/* 2. Camera (Top Right) */}
                <button
                  onClick={() => { setActiveMediaMode('MEAL'); setFabOpen(false); handleMediaSelect('CAMERA'); }}
                  className="bg-slate-800 hover:bg-slate-700 h-24 flex flex-col items-center justify-center gap-2 active:bg-slate-600 transition border-b border-slate-700"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-indigo-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
                  </svg>
                  <span className="text-sm font-bold text-slate-200">Camera</span>
                </button>

                {/* 3. Upload (Bottom Left) */}
                <div className="relative h-24 bg-slate-800 hover:bg-slate-700 active:bg-slate-600 transition flex flex-col items-center justify-center gap-2 cursor-pointer border-r border-slate-700">
                  <input
                    type="file"
                    accept="image/*"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                    onClick={() => setActiveMediaMode('MEAL')}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        handleImageUpload(file);
                        setFabOpen(false);
                      }
                    }}
                  />
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-emerald-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                  </svg>
                  <span className="text-sm font-bold text-slate-200">Upload</span>
                </div>

                {/* 4. Type (Bottom Right) */}
                <button
                  onClick={() => { setShowTextLogger(true); setFabOpen(false); }}
                  className="bg-slate-800 hover:bg-slate-700 h-24 flex flex-col items-center justify-center gap-2 active:bg-slate-600 transition"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-rose-400">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
                  </svg>
                  <span className="text-sm font-bold text-slate-200">Type</span>
                </button>
              </div>
            )}

            {/* MAIN FAB BUTTON */}
            <button
              onClick={() => setFabOpen(!fabOpen)}
              className={`w-14 h-14 bg-indigo-600 rounded-full shadow-xl flex items-center justify-center text-white transition-transform ${fabOpen ? 'rotate-45' : ''}`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-8 h-8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            </button>
          </div>

          {/* Backdrop for FAB */}
          {fabOpen && (
            <div
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-30"
              onClick={() => setFabOpen(false)}
            />
          )}
        </>
      )}

    </div>
  );
}

export default App;