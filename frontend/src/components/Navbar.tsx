import React, { useState, useEffect } from 'react';
import { useTheme } from '../context/ThemeContext';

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
  const { isDark, toggleTheme } = useTheme();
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
    <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 px-4 sm:px-6 py-3 transition-colors duration-200">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        {/* Left: Brand & Tagline */}
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center shadow-md shadow-indigo-500/20">
            <span className="text-white font-black text-lg">⚡</span>
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">StreamPulse Analytics</h1>
              <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20">
                Phase 13
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Real-Time Streaming NLP Pipeline & Telemetry Dashboard</p>
          </div>
        </div>

        {/* Right: Actions, Auto-refresh & Theme Toggle */}
        <div className="flex items-center flex-wrap gap-2 text-xs">
          {/* Live Clock & Last Updated */}
          <div className="hidden md:flex items-center space-x-2 px-3 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 text-slate-600 dark:text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Local: {timeStr}</span>
            {lastUpdated && (
              <span className="text-slate-400 dark:text-slate-500 text-[11px]">
                (Updated {lastUpdated.toLocaleTimeString()})
              </span>
            )}
          </div>

          {/* Polling Interval Selector */}
          <div className="flex items-center space-x-1.5 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 rounded-md px-2.5 py-1 text-slate-700 dark:text-slate-300">
            <span className="text-slate-500 dark:text-slate-400">Auto-refresh:</span>
            <select
              value={refreshInterval}
              onChange={(e) => onIntervalChange(Number(e.target.value))}
              className="bg-transparent text-slate-900 dark:text-white font-medium focus:outline-none cursor-pointer"
            >
              <option value={0} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">Paused</option>
              <option value={5000} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">5s</option>
              <option value={10000} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">10s</option>
              <option value={30000} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">30s</option>
            </select>
          </div>

          {/* Theme Toggle Button */}
          <button
            onClick={toggleTheme}
            type="button"
            className="flex items-center justify-center w-8 h-8 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700/60 text-slate-700 dark:text-slate-200 transition focus:outline-none focus:ring-2 focus:ring-blue-500/50"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {isDark ? (
              <svg className="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            ) : (
              <svg className="w-4 h-4 text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            )}
          </button>

          {/* Refresh Button */}
          <button
            onClick={onRefresh}
            disabled={isLoading}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md font-medium text-white transition shadow-sm ${
              isLoading
                ? 'bg-slate-400 dark:bg-slate-700 cursor-not-allowed text-slate-200 dark:text-slate-400'
                : 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800 shadow-blue-500/20'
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
