import React from 'react';
import { WeightLog } from '../types';

interface WeightChartProps {
    logs: WeightLog[];
}

const WeightChart: React.FC<WeightChartProps> = ({ logs }) => {
    if (!logs || logs.length < 2) {
        return (
            <div className="p-4 bg-slate-900/50 rounded-xl border border-slate-800 text-center">
                <p className="text-slate-500 text-xs">Chart needs at least 2 data points</p>
            </div>
        );
    }

    // Sort logs by date
    const sorted = [...logs].sort((a, b) => a.date - b.date);

    // Find min/max for scale
    const minW = Math.min(...sorted.map(l => l.weight)) - 1;
    const maxW = Math.max(...sorted.map(l => l.weight)) + 1;

    // SVG Dimensions
    const width = 100; // viewBox units
    const height = 40; // viewBox units
    const padding = 2;

    // Coordinate conversion
    const getX = (index: number) => {
        return padding + (index / (sorted.length - 1)) * (width - 2 * padding);
    };

    const getY = (weight: number) => {
        return height - padding - ((weight - minW) / (maxW - minW)) * (height - 2 * padding);
    };

    // Build path
    const pathData = sorted.map((log, index) => {
        const x = getX(index);
        const y = getY(log.weight);
        return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
    }).join(' ');

    const areaData = `${pathData} L ${getX(sorted.length - 1)} ${height} L ${getX(0)} ${height} Z`;

    return (
        <div className="w-full mb-6">
            <div className="flex justify-between items-end mb-2 px-1">
                <h3 className="text-sm font-bold text-slate-400">Weight Trend</h3>
                <span className="text-xs text-emerald-500 font-mono">{sorted[sorted.length - 1]?.weight} kg</span>
            </div>
            <div className="w-full h-32 bg-slate-900 rounded-xl border border-slate-800 overflow-hidden relative">
                <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full" preserveAspectRatio="none">
                    {/* Gradient Definition */}
                    <defs>
                        <linearGradient id="chartGradient" x1="0" x2="0" y1="0" y2="1">
                            <stop offset="0%" stopColor="#10b981" stopOpacity="0.2" />
                            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                        </linearGradient>
                    </defs>

                    {/* Fill Area */}
                    <path d={areaData} fill="url(#chartGradient)" stroke="none" />

                    {/* Line */}
                    <path d={pathData} fill="none" stroke="#10b981" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />

                    {/* Dots */}
                    {sorted.map((log, i) => (
                        <circle
                            key={i}
                            cx={getX(i)}
                            cy={getY(log.weight)}
                            r="1.5"
                            fill="#064e3b"
                            stroke="#10b981"
                            strokeWidth="0.5"
                        />
                    ))}
                </svg>
            </div>
        </div>
    );
};

export default WeightChart;
