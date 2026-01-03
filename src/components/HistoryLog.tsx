import React from 'react';
import { FoodLogItem } from '../types';

interface HistoryLogProps {
  logs: FoodLogItem[];
  onClear: () => void;
  onDelete: (id: string) => void;
  onEdit: (log: FoodLogItem) => void;
}

const HistoryLog: React.FC<HistoryLogProps> = ({ logs, onClear, onDelete, onEdit }) => {
  if (logs.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500">
        <p>No meals logged today.</p>
        <p className="text-sm">Tap a button below to start.</p>
      </div>
    );
  }

  return (
    <div className="bg-slate-900 rounded-xl shadow-lg border border-slate-800 overflow-hidden">
      <div className="flex justify-between items-center p-4 border-b border-slate-800 bg-slate-800/50">
        <h3 className="font-semibold text-slate-200">Today's Log</h3>
        <button
          onClick={onClear}
          className="text-xs text-red-400 hover:text-red-300 font-medium px-2 py-1 hover:bg-red-900/20 rounded transition"
        >
          Clear All
        </button>
      </div>
      <ul className="divide-y divide-slate-800">
        {logs.map((log) => (
          <li key={log.id} className="p-4 flex justify-between items-center hover:bg-slate-800/50 transition-colors">
            <div className="flex-1">
              <p className="font-medium text-slate-200">{log.name}</p>

              {/* Macro breakdown row */}
              <div className="flex gap-3 text-xs mt-1 mb-1">
                <span className="text-blue-400 font-medium">P: {Math.round(log.protein)}g</span>
                <span className="text-amber-400 font-medium">C: {Math.round(log.carbs)}g</span>
                <span className="text-purple-400 font-medium">F: {Math.round(log.fat)}g</span>
              </div>

              <div className="flex gap-2 text-[10px] text-slate-500">
                <span>{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                <span>•</span>
                {log.weightGrams && <span>{log.weightGrams}g</span>}
                {log.weightGrams && <span>•</span>}
                <span className="capitalize">{log.type}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-bold text-lg text-emerald-400">{log.calories}</span>
              <button
                onClick={() => onEdit(log)}
                className="text-slate-600 hover:text-blue-500 transition-colors p-1 mr-1"
                aria-label="Edit log"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </button>
              <button
                onClick={() => onDelete(log.id)}
                className="text-slate-600 hover:text-red-500 transition-colors p-1"
                aria-label="Delete log"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default HistoryLog;
