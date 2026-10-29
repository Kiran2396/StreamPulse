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
    <section className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-4 sm:p-5 mb-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Info & Description */}
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-lg">
              {source === 'youtube' ? '▶️' : source === 'reddit' ? '🤖' : '📥'}
            </span>
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              {source === 'youtube'
                ? 'YouTube Data API Ingestion'
                : source === 'reddit'
                ? 'Reddit Stream (Simulated Demo)'
                : 'Hacker News Ingestion Pipeline'}
            </h2>
            {ytScheduler && source === 'youtube' && (
              <span
                className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                  ytScheduler.pollingActive
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-slate-700 text-slate-400 border-slate-600'
                }`}
                title={`Polling every ${ytScheduler.intervalSeconds}s${
                  ytScheduler.nextRun ? ` · Next run: ${new Date(ytScheduler.nextRun).toLocaleTimeString()}` : ''
                }`}
              >
                {ytScheduler.pollingActive ? `Poller: Active (${ytScheduler.intervalSeconds}s)` : 'Poller: Inactive'}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">
            {source === 'youtube'
              ? 'Discovers latest published videos and eligible comments, checks duplicate keys, and streams to Kafka and NLP.'
              : source === 'reddit'
              ? 'Injects deterministic synthetic Reddit fixtures (isSimulated=true) to verify the end-to-end streaming NLP pipeline.'
              : 'Fetches live top stories from Firebase Hacker News API, checks duplicate keys in MongoDB, and publishes to Kafka raw-posts.'}
          </p>
        </div>

        {/* Right: Controls */}
        <div className="flex items-center flex-wrap gap-2.5">
          {/* Source selector */}
          <div className="flex items-center space-x-1.5 bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5">
            <label htmlFor="source-select" className="text-xs text-slate-400 font-medium">
              Source:
            </label>
            <select
              id="source-select"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              disabled={isIngesting}
              className="bg-slate-800 text-white text-xs font-semibold px-2 py-0.5 rounded border border-slate-600 focus:outline-none focus:border-blue-500"
            >
              <option value="hacker-news">Hacker News (Live)</option>
              <option value="youtube">YouTube (Live API)</option>
              <option value="reddit">Reddit (Demo Mock)</option>
            </select>
          </div>

          <div className="flex items-center space-x-1.5 bg-slate-900 border border-slate-700 rounded-md px-2.5 py-1.5">
            <label htmlFor="limit-input" className="text-xs text-slate-400 font-medium">
              Limit:
            </label>
            <input
              id="limit-input"
              type="number"
              min={1}
              max={50}
              value={limit}
              onChange={(e) => setLimit(Math.max(1, Math.min(50, parseInt(e.target.value) || 10)))}
              disabled={isIngesting}
              className="w-14 bg-slate-800 text-white text-xs font-semibold px-2 py-0.5 rounded border border-slate-600 focus:outline-none focus:border-blue-500 text-center"
            />
          </div>

          {/* Quick preset chips */}
          <div className="hidden sm:flex items-center space-x-1">
            {[5, 10, 20].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLimit(preset)}
                disabled={isIngesting}
                className={`px-2 py-1 text-[11px] rounded font-medium transition ${
                  limit === preset
                    ? 'bg-blue-600/30 text-blue-400 border border-blue-500/40'
                    : 'bg-slate-800 text-slate-400 hover:text-white border border-slate-700'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          {/* Trigger button */}
          <button
            onClick={handleTriggerIngestion}
            disabled={isIngesting}
            className={`flex items-center space-x-2 px-4 py-2 rounded-md font-semibold text-xs transition shadow-md ${
              isIngesting
                ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-indigo-500/20 active:scale-95'
            }`}
          >
            {isIngesting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-slate-400 border-t-white rounded-full animate-spin"></span>
                <span>Ingesting Feed...</span>
              </>
            ) : (
              <>
                <span>🚀</span>
                <span>Trigger Ingestion</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Result Metrics Grid */}
      {result && (
        <div className="mt-4 pt-4 border-t border-slate-700/60 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
          <div className="bg-slate-900/80 rounded p-2 text-center border border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">Fetched</span>
            <p className="text-sm font-bold text-white mt-0.5">{result.fetched}</p>
          </div>
          <div className="bg-slate-900/80 rounded p-2 text-center border border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-medium">New / Inserted</span>
            <p className="text-sm font-bold text-emerald-400 mt-0.5">{result.inserted}</p>
          </div>
          <div className="bg-slate-900/80 rounded p-2 text-center border border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-amber-400 font-medium">Duplicates</span>
            <p className="text-sm font-bold text-amber-400 mt-0.5">{result.duplicates}</p>
          </div>
          <div className="bg-slate-900/80 rounded p-2 text-center border border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-indigo-400 font-medium">Kafka Published</span>
            <p className="text-sm font-bold text-indigo-400 mt-0.5">{result.kafkaPublished}</p>
          </div>
          <div className="bg-slate-900/80 rounded p-2 text-center border border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-rose-400 font-medium">Kafka Failed</span>
            <p className="text-sm font-bold text-rose-400 mt-0.5">{result.kafkaFailed}</p>
          </div>
          <div className="bg-slate-900/80 rounded p-2 text-center border border-slate-800">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">DB Failures</span>
            <p className="text-sm font-bold text-slate-300 mt-0.5">{result.failed}</p>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`mt-3 px-3.5 py-2.5 rounded text-xs flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20'
              : feedback.type === 'warning'
              ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
              : 'bg-rose-500/10 text-rose-300 border-rose-500/20'
          }`}
        >
          <div className="flex items-center space-x-2">
            <span>
              {feedback.type === 'success' ? '✓' : feedback.type === 'warning' ? '⚠️' : '✗'}
            </span>
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-white text-xs font-bold ml-2"
          >
            ✕
          </button>
        </div>
      )}
    </section>
  );
};
