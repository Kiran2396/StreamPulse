import React, { useState } from 'react';
import { apiService } from '../services/api';
import type { IngestionResult, HealthResponse } from '../types/api';

interface IngestionPanelProps {
  onIngestionComplete: () => void;
  health?: HealthResponse | null;
}

export const IngestionPanel: React.FC<IngestionPanelProps> = ({ onIngestionComplete, health }) => {
  const [source, setSource] = useState<string>('hacker-news');
  const [limit, setLimit] = useState<number>(10);
  const [isIngesting, setIsIngesting] = useState<boolean>(false);
  const [result, setResult] = useState<IngestionResult | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    message: string;
  } | null>(null);

  const ytScheduler = health?.sources?.youtube?.scheduler;

  const handleTriggerIngestion = async () => {
    if (isIngesting) return;

    setIsIngesting(true);
    setFeedback(null);
    setResult(null);

    try {
      const mode = source === 'reddit' ? 'mock' : undefined;
      const res = await apiService.runIngestion(limit, source, mode);

      if (res.data) {
        setResult(res.data);
      }

      if (res.warning) {
        setFeedback({
          type: 'warning',
          message: res.warning,
        });
      } else if (res.message) {
        setFeedback({
          type: 'warning',
          message: res.message,
        });
      } else if (res.success) {
        const newCount = res.data?.inserted || 0;
        const dupCount = res.data?.duplicates || 0;
        setFeedback({
          type: 'success',
          message: newCount > 0
            ? `Ingestion completed: ${newCount} new record(s) inserted and published to Kafka.`
            : `Ingestion completed: ${dupCount} record(s) inspected, all were existing duplicates (no new items).`,
        });
      } else {
        setFeedback({
          type: 'error',
          message: res.message || 'Ingestion encountered an issue.',
        });
      }

      // Refresh analytics & table
      onIngestionComplete();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Data source or backend ingestion service unavailable.',
      });
    } finally {
      setIsIngesting(false);
    }
  };

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 sm:p-6 mb-6 shadow-xs transition">
      {/* Source Selection Cards Row */}
      <div className="mb-5">
        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2.5">
          Select Ingestion Connector
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Hacker News */}
          <button
            type="button"
            onClick={() => setSource('hacker-news')}
            disabled={isIngesting}
            className={`p-3 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${
              source === 'hacker-news'
                ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-500/10 shadow-xs'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white">Hacker News</span>
              <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                Live API
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              Firebase Algolia top stories streaming to Kafka topic raw-posts.
            </p>
          </button>

          {/* YouTube */}
          <button
            type="button"
            onClick={() => setSource('youtube')}
            disabled={isIngesting}
            className={`p-3 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${
              source === 'youtube'
                ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-500/10 shadow-xs'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white">YouTube Data API</span>
              <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-500/20">
                Continuous Poller
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              YouTube v3 video & comment search with automated duplicate deduplication.
            </p>
          </button>

          {/* Reddit (Simulated Mock Demo) */}
          <button
            type="button"
            onClick={() => setSource('reddit')}
            disabled={isIngesting}
            className={`p-3 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${
              source === 'reddit'
                ? 'border-amber-600 bg-amber-50/60 dark:bg-amber-500/10 shadow-xs'
                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-bold text-slate-900 dark:text-white">Reddit (Demo Mock)</span>
              <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                Simulated Provenance
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              Deterministic synthetic Reddit test fixtures verifying Spark & NLP stream pipeline.
            </p>
          </button>
        </div>
      </div>

      {/* YouTube Continuous Scheduler Telemetry Card */}
      {source === 'youtube' && ytScheduler && (
        <div className="mb-5 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
            <div className="flex items-center space-x-2">
              <span className="relative flex h-2 w-2">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  ytScheduler.pollingActive ? 'bg-emerald-400' : 'bg-slate-400'
                }`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${
                  ytScheduler.pollingActive ? 'bg-emerald-500' : 'bg-slate-500'
                }`} />
              </span>
              <span className="font-bold text-slate-900 dark:text-white">
                YouTube Automated Background Scheduler
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                Interval: {ytScheduler.intervalSeconds}s
              </span>
            </div>
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
              ytScheduler.quotaExceeded
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20'
            }`}>
              {ytScheduler.quotaExceeded ? 'Quota Backoff Active' : 'API Quota Healthy'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-slate-700/80">
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">Status:</span>
              <span className="font-semibold text-slate-900 dark:text-white capitalize">
                {ytScheduler.pollingActive ? 'Continuous Polling' : 'Idle'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">Consecutive Failures:</span>
              <span className="font-semibold font-mono text-slate-900 dark:text-white">
                {ytScheduler.consecutiveFailures}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">Last Attempt:</span>
              <span className="font-mono text-slate-900 dark:text-white">
                {ytScheduler.lastAttempt ? new Date(ytScheduler.lastAttempt).toLocaleTimeString() : 'None'}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">Next Execution:</span>
              <span className="font-mono text-slate-900 dark:text-white">
                {ytScheduler.nextRun ? new Date(ytScheduler.nextRun).toLocaleTimeString() : 'Scheduled on cycle'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Action Bar (Limit & Trigger) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-lg px-3 py-1.5">
            <label htmlFor="limit-input" className="text-xs text-slate-600 dark:text-slate-400 font-medium">
              Record Limit:
            </label>
            <input
              id="limit-input"
              type="number"
              min={1}
              max={50}
              value={limit}
              onChange={(e) => setLimit(Math.max(1, Math.min(50, parseInt(e.target.value) || 10)))}
              disabled={isIngesting}
              className="w-12 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-bold px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-blue-500 text-center"
            />
          </div>

          {/* Quick preset chips */}
          <div className="flex items-center space-x-1.5">
            {[5, 10, 20].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLimit(preset)}
                disabled={isIngesting}
                className={`px-2.5 py-1 text-xs rounded-md font-medium transition cursor-pointer ${
                  limit === preset
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Trigger button */}
        <button
          onClick={handleTriggerIngestion}
          disabled={isIngesting}
          className={`flex items-center justify-center space-x-2 px-4 py-2 rounded-lg font-semibold text-xs transition shadow-xs cursor-pointer ${
            isIngesting
              ? 'bg-slate-300 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700 text-white active:scale-98'
          }`}
        >
          {isIngesting ? (
            <>
              <span className="w-3.5 h-3.5 border-2 border-slate-400 border-t-white rounded-full animate-spin" />
              <span>Ingesting Feed...</span>
            </>
          ) : (
            <>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              <span>Trigger Manual Ingestion</span>
            </>
          )}
        </button>
      </div>

      {/* Result Metrics Grid */}
      {result && (
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
          <div className="bg-slate-50 dark:bg-slate-800/80 rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/60">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-medium">Fetched</span>
            <p className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{result.fetched}</p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/80 rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/60">
            <span className="text-[10px] uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-medium">New / Inserted</span>
            <p className="text-base font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{result.inserted}</p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/80 rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/60">
            <span className="text-[10px] uppercase tracking-wider text-amber-600 dark:text-amber-400 font-medium">Duplicates</span>
            <p className="text-base font-bold text-amber-600 dark:text-amber-400 mt-0.5">{result.duplicates}</p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/80 rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/60">
            <span className="text-[10px] uppercase tracking-wider text-indigo-600 dark:text-indigo-400 font-medium">Kafka Published</span>
            <p className="text-base font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">{result.kafkaPublished}</p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/80 rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/60">
            <span className="text-[10px] uppercase tracking-wider text-rose-600 dark:text-rose-400 font-medium">Kafka Failed</span>
            <p className="text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5">{result.kafkaFailed}</p>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/80 rounded-lg p-2.5 text-center border border-slate-200 dark:border-slate-700/60">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-medium">DB Failures</span>
            <p className="text-base font-bold text-slate-700 dark:text-slate-300 mt-0.5">{result.failed}</p>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`mt-4 px-3.5 py-2.5 rounded-lg text-xs flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/20'
              : feedback.type === 'warning'
              ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/20'
              : 'bg-rose-50 dark:bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-500/20'
          }`}
        >
          <div className="flex items-center space-x-2">
            <span className="font-bold">
              {feedback.type === 'success' ? '✓' : feedback.type === 'warning' ? '⚠️' : '✗'}
            </span>
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-white text-xs font-bold ml-2 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}
    </section>
  );
};
