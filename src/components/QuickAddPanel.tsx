import React, { useState } from 'react';
import { FoodLogItem } from '../types';

interface QuickAddPanelProps {
  logs: FoodLogItem[];
  onQuickAdd: (item: FoodLogItem) => void;
  onClose: () => void;
}

const QuickAddPanel: React.FC<QuickAddPanelProps> = ({ logs, onQuickAdd, onClose }) => {
  const [activeTab, setActiveTab] = useState<FoodLogItem['category']>('breakfast');
  const categories: FoodLogItem['category'][] = ['breakfast', 'lunch', 'dinner', 'snack'];

  // Logic to find frequent/recent meals per category
  // We want the last 5 distinct items for the active category
  const getRecentItems = (category: FoodLogItem['category']) => {
    if (!category) return [];
    
    const uniqueMap = new Map<string, FoodLogItem>();
    
    // Iterate backwards
    for (let i = logs.length - 1; i >= 0; i--) {
        const log = logs[i];
        if (log.category === category && !uniqueMap.has(log.name)) {
            uniqueMap.set(log.name, log);
        }
        if (uniqueMap.size >= 10) break; 
    }
    
    return Array.from(uniqueMap.values());
  };

  const currentItems = getRecentItems(activeTab);

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-slate-900 w-full max-w-sm rounded-2xl border border-slate-800 p-6 shadow-2xl animate-slide-up flex flex-col max-h-[80vh]">
        <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-bold text-white">Quick Add</h3>
            <button onClick={onClose} className="p-2 text-slate-400 hover:text-white">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
            </button>
        </div>

        {/* Tabs */}
        <div className="flex bg-slate-800 p-1 rounded-lg mb-4">
            {categories.map(cat => (
                <button
                    key={cat}
                    onClick={() => setActiveTab(cat)}
                    className={`flex-1 py-2 text-xs font-bold capitalize rounded-md transition ${activeTab === cat ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                >
                    {cat}
                </button>
            ))}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto space-y-2 min-h-0">
            {currentItems.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-sm">
                    No recent meals for {activeTab}.
                </div>
            ) : (
                currentItems.map(item => (
                    <button
                        key={item.id}
                        onClick={() => onQuickAdd(item)}
                        className="w-full bg-slate-800/50 hover:bg-slate-800 border border-slate-700/50 hover:border-slate-600 p-3 rounded-xl flex justify-between items-center transition group text-left"
                    >
                        <span className="font-medium text-slate-200 group-hover:text-white truncate pr-2">{item.name}</span>
                        <span className="text-xs font-bold text-emerald-400 whitespace-nowrap">{item.calories} kcal</span>
                    </button>
                ))
            )}
        </div>
      </div>
    </div>
  );
};

export default QuickAddPanel;
