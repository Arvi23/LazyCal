import React from 'react';
import { FoodLogItem } from '../types';

interface QuickAddPanelProps {
    logs: FoodLogItem[];
    onQuickAdd: (item: FoodLogItem) => void;
}

const QuickAddPanel: React.FC<QuickAddPanelProps> = ({ logs, onQuickAdd }) => {
    // Logic to find frequent/recent meals per category
    // We want the last 3 distinct items for each category

    const getRecentItems = (category: FoodLogItem['category']) => {
        if (!category) return [];

        const uniqueMap = new Map<string, FoodLogItem>();

        // Iterate backwards to get most recent first
        for (let i = logs.length - 1; i >= 0; i--) {
            const log = logs[i];
            if (log.category === category && !uniqueMap.has(log.name)) {
                uniqueMap.set(log.name, log);
            }
            if (uniqueMap.size >= 4) break; // Limit to 4
        }

        return Array.from(uniqueMap.values());
    };

    const categories: FoodLogItem['category'][] = ['breakfast', 'lunch', 'dinner', 'snack'];

    // Only render if we have history
    if (logs.length === 0) return null;

    const hasAnyQuickAdds = categories.some(cat => getRecentItems(cat).length > 0);
    if (!hasAnyQuickAdds) return null;

    return (
        <div className="mb-6">
            <h3 className="text-md font-bold text-slate-300 mb-3">Quick Add</h3>
            <div className="space-y-4">
                {categories.map(cat => {
                    const items = getRecentItems(cat);
                    if (items.length === 0) return null;

                    return (
                        <div key={cat}>
                            <h4 className="text-xs font-bold text-slate-500 uppercase mb-2 ml-1">{cat}</h4>
                            <div className="flex flex-wrap gap-2">
                                {items.map(item => (
                                    <button
                                        key={item.id}
                                        onClick={() => onQuickAdd(item)}
                                        className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs py-2 px-3 rounded-full transition active:scale-95 flex items-center gap-2"
                                    >
                                        <span>{item.name}</span>
                                        <span className="opacity-50 text-[10px]">{item.calories} cal</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default QuickAddPanel;
