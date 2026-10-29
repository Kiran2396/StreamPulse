import React, { useState, useEffect, useRef } from 'react';
import type { PageId } from '../types/navigation';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

interface AppLayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onRefresh?: () => void;
  isLoading?: boolean;
  refreshInterval?: number;
  onIntervalChange?: (interval: number) => void;
  lastUpdated?: Date | null;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  activePage,
  onNavigate,
  onRefresh,
  isLoading = false,
  refreshInterval,
  onIntervalChange,
  lastUpdated,
  children,
}) => {
  // On desktop (>=1024px), sidebar defaults to open. On mobile/tablet (<1024px), defaults to closed.
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024;
    }
    return false;
  });

  const prevIsDesktopRef = useRef(
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );

  useEffect(() => {
    const handleResize = () => {
      const isDesktop = window.innerWidth >= 1024;
      if (isDesktop !== prevIsDesktopRef.current) {
        prevIsDesktopRef.current = isDesktop;
        setIsSidebarOpen(isDesktop);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080d1a] text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      {/* Sidebar Navigation */}
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Main Content Area (offset by sidebar width on large screens when open) */}
      <div
        className={`flex-1 flex flex-col min-h-screen transition-all duration-300 ease-in-out ${
          isSidebarOpen ? 'lg:pl-72' : 'lg:pl-0'
        }`}
      >
        {/* Topbar */}
        <Topbar
          activePage={activePage}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          isSidebarOpen={isSidebarOpen}
          onRefresh={onRefresh}
          isLoading={isLoading}
          refreshInterval={refreshInterval}
          onIntervalChange={onIntervalChange}
          lastUpdated={lastUpdated}
        />

        {/* Dynamic Page Container */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>

        {/* Global SaaS Footer */}
        <footer className="border-t border-slate-200 dark:border-slate-800/80 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
          <p>StreamPulse · Distributed Real-Time Streaming & NLP Platform</p>
          <p className="text-[11px] text-slate-400 dark:text-slate-600 mt-0.5">
            React 19 · Vite 8 · Tailwind CSS · PySpark 3.5.1 · Kafka 3.7 · VADER NLP · SQLite Edge
          </p>
        </footer>
      </div>
    </div>
  );
};
