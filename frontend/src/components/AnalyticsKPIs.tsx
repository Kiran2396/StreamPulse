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
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="bg-slate-800/40 border border-slate-700/50 rounded-lg p-4 animate-pulse h-24" />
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
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
      {/* 1. Total Posts */}
      <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-4 flex flex-col justify-between hover:border-slate-600 transition">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Total Records</span>
          <span className="text-sm">📊</span>
        </div>
        <div className="mt-2">
          <p className="text-2xl font-extrabold text-white tracking-tight">{total.toLocaleString()}</p>
          <span className="text-[11px] text-slate-400 font-medium">MongoDB capstone.posts</span>
        </div>
      </div>

      {/* 2. Positive */}
      <div className="bg-slate-800/60 border border-emerald-900/30 rounded-lg p-4 flex flex-col justify-between hover:border-emerald-600/50 transition">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-emerald-400 uppercase tracking-wider">Positive</span>
          <span className="text-sm">😊</span>
        </div>
        <div className="mt-2">
          <div className="flex items-baseline space-x-2">
            <p className="text-2xl font-extrabold text-emerald-400 tracking-tight">{positive}</p>
            <span className="text-xs font-semibold text-emerald-500/80">({posPct}%)</span>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">Compound score &gt; +0.05</span>
        </div>
      </div>

      {/* 3. Neutral */}
      <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-4 flex flex-col justify-between hover:border-slate-500 transition">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">Neutral</span>
          <span className="text-sm">😐</span>
        </div>
        <div className="mt-2">
          <div className="flex items-baseline space-x-2">
            <p className="text-2xl font-extrabold text-slate-200 tracking-tight">{neutral}</p>
            <span className="text-xs font-semibold text-slate-400">({neuPct}%)</span>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">Classified neutral score</span>
        </div>
      </div>

      {/* 4. Negative */}
      <div className="bg-slate-800/60 border border-rose-900/30 rounded-lg p-4 flex flex-col justify-between hover:border-rose-600/50 transition">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-rose-400 uppercase tracking-wider">Negative</span>
          <span className="text-sm">🙁</span>
        </div>
        <div className="mt-2">
          <div className="flex items-baseline space-x-2">
            <p className="text-2xl font-extrabold text-rose-400 tracking-tight">{negative}</p>
            <span className="text-xs font-semibold text-rose-500/80">({negPct}%)</span>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">Compound score &lt; -0.05</span>
        </div>
      </div>

      {/* 5. Unclassified (Explicitly Distinguished) */}
      <div className="col-span-2 sm:col-span-1 bg-slate-800/60 border border-amber-900/30 rounded-lg p-4 flex flex-col justify-between hover:border-amber-600/50 transition">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider">Unclassified</span>
          <span className="text-sm">⏳</span>
        </div>
        <div className="mt-2">
          <div className="flex items-baseline space-x-2">
            <p className="text-2xl font-extrabold text-amber-400 tracking-tight">{unclassified}</p>
            <span className="text-xs font-semibold text-amber-500/80">({unclassPct}%)</span>
          </div>
          <span className="text-[11px] text-slate-400 font-medium">Legacy / Pre-ML items</span>
        </div>
      </div>
    </div>
  );
};
