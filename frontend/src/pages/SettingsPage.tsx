import React from 'react';
import { PageHeader } from '../components/PageHeader';
import { useTheme } from '../context/ThemeContext';
import { THEME_STORAGE_KEY } from '../utils/theme';

export const SettingsPage: React.FC = () => {
  const { theme, setTheme } = useTheme();

  return (
    <div>
      <PageHeader
        badge="Preferences"
        title="Application Settings"
        description="Configure appearance, theme modes, and client-side streaming preferences."
      />

      <div className="space-y-6">
        {/* Appearance & Theme Section */}
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-xs">
          <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                Appearance & Theme
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Select your preferred visual style. Changes are automatically saved in local storage.
              </p>
            </div>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              Active: {theme.toUpperCase()}
            </span>
          </div>

          {/* Theme Option Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Dark Theme Option Card */}
            <div
              id="theme-option-dark"
              onClick={() => setTheme('dark')}
              className={`p-4 rounded-xl border-2 cursor-pointer transition flex flex-col justify-between ${
                theme === 'dark'
                  ? 'border-blue-600 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/20 shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center text-amber-300 text-xs">
                      🌙
                    </div>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">Dark Theme</span>
                  </div>
                  {theme === 'dark' && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
                      Active ✓
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Deep charcoal-navy surfaces (<code className="font-mono text-[11px]">#080d1a</code>), crisp high-contrast text, and restrained blue/violet accents. Ideal for low-light environments.
                </p>
              </div>

              {/* Visual preview chip */}
              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
                <div className="flex items-center space-x-1.5">
                  <span className="w-4 h-4 rounded-full bg-[#080d1a] border border-slate-700 shadow-2xs" title="#080d1a Background" />
                  <span className="w-4 h-4 rounded-full bg-[#0f172a] border border-slate-700 shadow-2xs" title="#0f172a Surface" />
                  <span className="w-4 h-4 rounded-full bg-blue-600 shadow-2xs" title="Primary Accent" />
                  <span className="w-4 h-4 rounded-full bg-emerald-500 shadow-2xs" title="Positive Accent" />
                </div>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">Charcoal Navy</span>
              </div>
            </div>

            {/* Light Theme Option Card */}
            <div
              id="theme-option-light"
              onClick={() => setTheme('light')}
              className={`p-4 rounded-xl border-2 cursor-pointer transition flex flex-col justify-between ${
                theme === 'light'
                  ? 'border-blue-600 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/20 shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-950/50'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center space-x-2.5">
                    <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 text-xs">
                      ☀️
                    </div>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">Light Theme</span>
                  </div>
                  {theme === 'light' && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
                      Active ✓
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Crisp off-white surfaces (<code className="font-mono text-[11px]">#f8fafc</code>), clean white cards (<code className="font-mono text-[11px]">#ffffff</code>), and dark slate typography. Ideal for daylight viewing.
                </p>
              </div>

              {/* Visual preview chip */}
              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
                <div className="flex items-center space-x-1.5">
                  <span className="w-4 h-4 rounded-full bg-[#f8fafc] border border-slate-300 shadow-2xs" title="#f8fafc Background" />
                  <span className="w-4 h-4 rounded-full bg-white border border-slate-300 shadow-2xs" title="#ffffff Surface" />
                  <span className="w-4 h-4 rounded-full bg-blue-600 shadow-2xs" title="Primary Accent" />
                  <span className="w-4 h-4 rounded-full bg-emerald-600 shadow-2xs" title="Positive Accent" />
                </div>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">Soft Slate</span>
              </div>
            </div>
          </div>

          {/* Storage Information */}
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span>Storage Key: </span>
              <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                localStorage['{THEME_STORAGE_KEY}']
              </code>
            </div>
            <div className="text-[11px] text-slate-400">
              System preference: <span className="font-semibold">{window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'}</span>
            </div>
          </div>
        </div>

        {/* Client Pipeline Information Card */}
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-xs">
          <h2 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider mb-1">
            Application Shell Architecture
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            StreamPulse SaaS Layout & Navigation Specifications
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
              <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500">Navigation</span>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mt-1">Hash Router</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Persistent across reloads & bookmarks</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
              <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500">Layout</span>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mt-1">Responsive Drawer</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Seamless mobile & desktop viewports</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80">
              <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500">Theme</span>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mt-1">Tailwind v4 Tokenized</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Zero-flash anti-FOUC initialization</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
