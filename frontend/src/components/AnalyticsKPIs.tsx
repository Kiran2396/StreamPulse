import React from 'react';
import type { AnalyticsStats } from '../types/api';

interface AnalyticsKPIsProps {
  stats: AnalyticsStats | null;
  loading: boolean;
  totalFilteredPosts?: number;
}

export const AnalyticsKPIs: React.FC<AnalyticsKPIsProps> = ({ stats, loading }) => {
  if (loading && !stats) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 mb-6">
        {[...Array(5)].map((_, i) => (
          <div
            key={i}
            className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 animate-pulse h-28"
          />
        ))}
      </div>
    );
  }

  const total = stats?.total || 0;
  const positive = stats?.sentiment.positive || 0;
  const neutral = stats?.sentiment.neutral || 0;
  const negative = stats?.sentiment.negative || 0;
  const unclassified = stats?.sentiment.unclassified || 0;

  const posPct = total > 0 ? Math.round((positive / total) * 100) : 0;
  const neuPct = total > 0 ? Math.round((neutral / total) * 100) : 0;
  const negPct = total > 0 ? Math.round((negative / total) * 100) : 0;
  const unclassPct = total > 0 ? Math.round((unclassified / total) * 100) : 0;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5 mb-6">
      {/* 1. Total Records */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 shadow-xs transition group">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Total Records
          </span>
          <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 7v10c0 2 1 3 3 3h10c2 0 3-1 3-3V7c0-2-1-3-3-3H7C5 4 4 5 4 7zM9 9h6M9 13h6M9 17h4" />
            </svg>
          </div>
        </div>
        <div className="mt-3">
          <p className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            {total.toLocaleString()}
          </p>
          <div className="flex items-center justify-between mt-1 text-[11px] text-slate-400 dark:text-slate-500 font-medium">
            <span>Indexed in MongoDB</span>
            <span className="font-mono text-emerald-600 dark:text-emerald-400">100%</span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div className="bg-blue-600 h-full rounded-full w-full" />
          </div>
        </div>
      </div>

      {/* 2. Positive Sentiment */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-emerald-300 dark:hover:border-emerald-700/60 shadow-xs transition group">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
            Positive
          </span>
          <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" />
            </svg>
          </div>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline justify-between">
            <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tracking-tight">
              {positive.toLocaleString()}
            </p>
            <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              {posPct}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium mt-1">
            Score &gt; +0.05
          </p>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div style={{ width: `${posPct}%` }} className="bg-emerald-500 h-full rounded-full transition-all duration-500" />
          </div>
        </div>
      </div>

      {/* 3. Neutral Sentiment */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 shadow-xs transition group">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
            Neutral
          </span>
          <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 12h8m-8 4h8m-8-8h8" />
            </svg>
          </div>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline justify-between">
            <p className="text-2xl font-extrabold text-slate-800 dark:text-slate-200 tracking-tight">
              {neutral.toLocaleString()}
            </p>
            <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {neuPct}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium mt-1">
            -0.05 ≤ Score ≤ +0.05
          </p>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div style={{ width: `${neuPct}%` }} className="bg-slate-400 dark:bg-slate-500 h-full rounded-full transition-all duration-500" />
          </div>
        </div>
      </div>

      {/* 4. Negative Sentiment */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-rose-300 dark:hover:border-rose-700/60 shadow-xs transition group">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider">
            Negative
          </span>
          <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018c.163 0 .326.02.485.06L17 4m-7 10v5a2 2 0 002 2h.095c.5 0 .905-.405.905-.905 0-.714.211-1.412.608-2.006L17 13V4m-7 10h2m7-6h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5" />
            </svg>
          </div>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline justify-between">
            <p className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 tracking-tight">
              {negative.toLocaleString()}
            </p>
            <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300">
              {negPct}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium mt-1">
            Score &lt; -0.05
          </p>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div style={{ width: `${negPct}%` }} className="bg-rose-500 h-full rounded-full transition-all duration-500" />
          </div>
        </div>
      </div>

      {/* 5. Unclassified Records */}
      <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-amber-300 dark:hover:border-amber-700/60 shadow-xs transition group">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
            Unclassified
          </span>
          <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        </div>
        <div className="mt-3">
          <div className="flex items-baseline justify-between">
            <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 tracking-tight">
              {unclassified.toLocaleString()}
            </p>
            <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300">
              {unclassPct}%
            </span>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-medium mt-1">
            Legacy / Pre-ML items
          </p>
          <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div style={{ width: `${unclassPct}%` }} className="bg-amber-500 h-full rounded-full transition-all duration-500" />
          </div>
        </div>
      </div>
    </div>
  );
};
