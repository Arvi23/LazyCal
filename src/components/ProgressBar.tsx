import React from 'react';

interface ProgressBarProps {
  label: string;
  current: number;
  max: number;
  unit?: string;
  colorClass: string; // e.g., "bg-emerald-500"
  bgClass: string;    // e.g., "text-emerald-400"
}

const ProgressBar: React.FC<ProgressBarProps> = ({ 
  label, 
  current, 
  max, 
  unit = 'g', 
  colorClass, 
  bgClass 
}) => {
  const percentage = Math.min(100, Math.max(0, (current / max) * 100));
  const isOverLimit = current > max;
  
  return (
    <div className="w-full relative pt-1 mb-3 last:mb-0">
      <div className="flex mb-1 items-center justify-between">
        <div>
          <span className={`text-[10px] font-bold uppercase tracking-wider ${bgClass}`}>
            {label}
          </span>
        </div>
        <div className="text-right">
          <span className={`text-xs font-semibold ${isOverLimit ? 'text-red-400' : 'text-slate-400'}`}>
            {Math.round(current)}<span className="text-[10px] opacity-70"> / {max}{unit}</span>
          </span>
        </div>
      </div>
      <div className="overflow-hidden h-2 text-xs flex rounded-full bg-slate-800">
        <div 
          style={{ width: `${percentage}%` }} 
          className={`shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center transition-all duration-500 ease-out rounded-full ${isOverLimit ? 'bg-red-500' : colorClass}`}
        >
        </div>
      </div>
    </div>
  );
};

export default ProgressBar;
