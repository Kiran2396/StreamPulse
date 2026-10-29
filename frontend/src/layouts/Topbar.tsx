import React from 'react';
import type { PageId } from '../types/navigation';
import { NAV_ITEMS } from '../types/navigation';
import { useTheme } from '../context/ThemeContext';

interface TopbarProps {
  activePage: PageId;
  onToggleSidebar: () => void;
  isSidebarOpen?: boolean;
  onRefresh?: () => void;
  isLoading?: boolean;
  refreshInterval?: number;
  onIntervalChange?: (interval: number) => void;
  lastUpdated?: Date | null;
}

export const Topbar: React.FC<TopbarProps> = ({
  activePage,
  onToggleSidebar,
  isSidebarOpen = false,
  onRefresh,
  isLoading = false,
  refreshInterval = 10000,
  onIntervalChange,
  lastUpdated,
}) => {
  const { theme, toggleTheme } = useTheme();
  const activeItem = NAV_ITEMS.find((item) => item.id === activePage);

  return (
    <header className="h-16 sticky top-0 z-30 bg-white/80 dark:bg-[#0c1322]/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80 px-4 sm:px-6 flex items-center justify-between">
      {/* Left: Menu Trigger + Breadcrumb */}
      <div className="flex items-center space-x-3">
        {/* Sidebar Toggle Button (Mobile Drawer & Desktop Collapse) */}
        <button
          id="sidebar-toggle-button"
          onClick={onToggleSidebar}
          type="button"
          className="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer transition"
          aria-label={isSidebarOpen ? "Collapse sidebar navigation" : "Open sidebar navigation"}
          title={isSidebarOpen ? "Collapse sidebar" : "Open sidebar"}
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        {/* Breadcrumb / Page Title */}
        <div className="flex items-center space-x-2 text-xs">
          <span className="text-slate-400 dark:text-slate-500 font-medium hidden sm:inline">
            StreamPulse
          </span>
          <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">/</span>
          <span className="font-semibold text-slate-900 dark:text-white capitalize">
            {activeItem?.label || 'Overview'}
          </span>
        </div>
      </div>

      {/* Right: Global SaaS Controls & Theme Switcher */}
      <div className="flex items-center space-x-2 sm:space-x-3">
        {/* Polling Interval Select */}
        {onIntervalChange && (
          <div className="hidden md:flex items-center space-x-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>Poll:</span>
            <select
              value={refreshInterval}
              onChange={(e) => onIntervalChange(Number(e.target.value))}
              aria-label="Select live stream polling interval"
              className="bg-slate-100 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded px-2 py-1 text-xs focus:outline-none focus:border-blue-500 transition"
            >
              <option value={5000}>5s</option>
              <option value={10000}>10s</option>
              <option value={30000}>30s</option>
              <option value={0}>Manual</option>
            </select>
          </div>
        )}

        {/* Manual Refresh Button */}
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={isLoading}
            type="button"
            className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700/80 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-md text-xs font-medium transition cursor-pointer disabled:opacity-50"
            title={lastUpdated ? `Last updated: ${lastUpdated.toLocaleTimeString()}` : 'Refresh'}
            aria-label="Refresh dashboard data"
          >
            <svg
              className={`w-3.5 h-3.5 text-slate-500 dark:text-slate-400 ${isLoading ? 'animate-spin text-blue-500' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            <span className="hidden sm:inline">{isLoading ? 'Syncing...' : 'Sync'}</span>
          </button>
        )}

        {/* Theme Toggle Button */}
        <button
          id="theme-toggle"
          onClick={toggleTheme}
          type="button"
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-200 transition focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? (
            /* Sun icon */
            <svg className="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
              />
            </svg>
          ) : (
            /* Moon icon */
            <svg className="w-4 h-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
              />
            </svg>
          )}
        </button>

        {/* Live Stream Status Indicator */}
        <div className="hidden lg:flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[11px] font-medium">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>Live Stream</span>
        </div>
      </div>
    </header>
  );
};
