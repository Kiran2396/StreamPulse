import React, { useState, useEffect } from 'react';

interface NavbarProps {
  onRefresh: () => void;
  isLoading: boolean;
  refreshInterval: number;
  onIntervalChange: (interval: number) => void;
  lastUpdated: Date | null;
}

export const Navbar: React.FC<NavbarProps> = ({
  onRefresh,
  isLoading,
  refreshInterval,
  onIntervalChange,
  lastUpdated,
}) => {
  const [timeStr, setTimeStr] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="bg-slate-900/95 backdrop-blur border-b border-slate-800 sticky top-0 z-30 px-4 sm:px-6 py-3.5">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        {/* Left: Brand & Tagline */}
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <span className="text-white font-black text-lg">⚡</span>
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-lg font-bold text-white tracking-tight">StreamPulse Analytics</h1>
              <span className="px-2 py-0.5 text-xs font-semibold rounded bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                Phase 9
              </span>
            </div>
            <p className="text-xs text-slate-400">Real-Time Streaming NLP Pipeline & Edge Monitoring</p>
          </div>
        </div>

        {/* Right: Actions & Auto-refresh */}
        <div className="flex items-center flex-wrap gap-2.5 text-xs">
          {/* Live Clock & Last Updated */}
          <div className="hidden md:flex items-center space-x-2 px-3 py-1.5 rounded-md bg-slate-800/80 border border-slate-700/60 text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Local: {timeStr}</span>
            {lastUpdated && (
              <span className="text-slate-500 text-[11px]">
                (Updated {lastUpdated.toLocaleTimeString()})
              </span>
            )}
          </div>

          {/* Polling Interval Selector */}
          <div className="flex items-center space-x-1.5 bg-slate-800/80 border border-slate-700/60 rounded-md px-2 py-1 text-slate-300">
            <span className="text-slate-400">Auto-refresh:</span>
            <select
              value={refreshInterval}
              onChange={(e) => onIntervalChange(Number(e.target.value))}
              className="bg-transparent text-white font-medium focus:outline-none cursor-pointer"
            >
              <option value={0} className="bg-slate-800 text-white">Paused</option>
              <option value={5000} className="bg-slate-800 text-white">5s</option>
              <option value={10000} className="bg-slate-800 text-white">10s</option>
              <option value={30000} className="bg-slate-800 text-white">30s</option>
            </select>
          </div>

          {/* Refresh Button */}
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-medium text-white transition shadow-sm ${
              isLoading
                ? 'bg-slate-700 cursor-not-allowed text-slate-400'
                : 'bg-blue-600 hover:bg-blue-500 active:bg-blue-700 shadow-blue-500/20'
            }`}
          >
            <span className={`inline-block ${isLoading ? 'animate-spin' : ''}`}>🔄</span>
            <span>{isLoading ? 'Updating...' : 'Refresh'}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
