import React from 'react';
import { PageHeader } from '../components/PageHeader';
import { AnalyticsKPIs } from '../components/AnalyticsKPIs';
import type { PageId } from '../types/navigation';
import type { AnalyticsStats, HealthResponse, PostItem } from '../types/api';

interface OverviewPageProps {
  stats: AnalyticsStats | null;
  statsLoading?: boolean;
  health: HealthResponse | null;
  posts: PostItem[];
  postsLoading?: boolean;
  onNavigate: (page: PageId) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  stats,
  statsLoading = false,
  health,
  posts,
  postsLoading = false,
  onNavigate,
}) => {
  const total = stats?.total || 0;
  const positive = stats?.sentiment.positive || 0;
  const neutral = stats?.sentiment.neutral || 0;
  const negative = stats?.sentiment.negative || 0;

  const posPct = total > 0 ? Math.round((positive / total) * 100) : 0;
  const neuPct = total > 0 ? Math.round((neutral / total) * 100) : 0;
  const negPct = total > 0 ? Math.round((negative / total) * 100) : 0;

  const recentPosts = posts.slice(0, 5);

  const cleanPostText = (raw: string = ''): string => {
    return raw
      .replace(/<[^>]+>/g, ' ')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&#x27;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Executive Pulse"
        title="Streaming Analytics Overview"
        description="Real-time KPI metrics, sentiment distribution, source throughput, and recent stream records processed via Kafka and Spark."
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => onNavigate('analytics')}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white transition shadow-sm cursor-pointer"
            >
              Detailed Analytics →
            </button>
            <button
              onClick={() => onNavigate('posts')}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
            >
              Post Explorer
            </button>
          </div>
        }
      />

      {/* 1. Reusable Analytics KPIs Top Row */}
      <AnalyticsKPIs stats={stats} loading={statsLoading} />

      {/* 2. Middle Row: Compact Sentiment & Source Activity Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Compact Sentiment Pulse */}
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3.5 pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                Sentiment Pulse Ratio
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20">
                VADER Classifier
              </span>
            </div>

            {/* Visual Multi-Segment Bar */}
            <div className="w-full h-3 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800 mb-4 border border-slate-200 dark:border-slate-700">
              <div
                style={{ width: `${posPct}%` }}
                className="bg-emerald-500 transition-all duration-500"
                title={`Positive: ${posPct}%`}
              />
              <div
                style={{ width: `${neuPct}%` }}
                className="bg-slate-400 dark:bg-slate-500 transition-all duration-500"
                title={`Neutral: ${neuPct}%`}
              />
              <div
                style={{ width: `${negPct}%` }}
                className="bg-rose-500 transition-all duration-500"
                title={`Negative: ${negPct}%`}
              />
            </div>

            {/* Metric Rows */}
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20">
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 block">
                  Positive
                </span>
                <span className="text-xl font-extrabold text-slate-900 dark:text-white block mt-0.5">
                  {positive.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  {posPct}% of volume
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                  Neutral
                </span>
                <span className="text-xl font-extrabold text-slate-900 dark:text-white block mt-0.5">
                  {neutral.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  {neuPct}% of volume
                </span>
              </div>

              <div className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20">
                <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 block">
                  Negative
                </span>
                <span className="text-xl font-extrabold text-slate-900 dark:text-white block mt-0.5">
                  {negative.toLocaleString()}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  {negPct}% of volume
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              Total Classified: {total.toLocaleString()}
            </span>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-blue-600 dark:text-blue-400 hover:underline font-semibold text-xs cursor-pointer"
            >
              Explore Trends & Donut →
            </button>
          </div>
        </div>

        {/* Source Activity Summary */}
        <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3.5 pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                Source Throughput Breakdown
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {stats?.sources.length || 0} Connected
              </span>
            </div>

            <div className="space-y-2.5">
              {stats?.sources && stats.sources.length > 0 ? (
                stats.sources.map((src) => {
                  const srcPct = total > 0 ? Math.round((src.count / total) * 100) : 0;
                  const isSimulated = src.source.toLowerCase().includes('reddit');
                  return (
                    <div
                      key={src.source}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 text-xs"
                    >
                      <div className="flex items-center space-x-2">
                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                        <span className="font-semibold text-slate-900 dark:text-white capitalize">
                          {src.source}
                        </span>
                        {isSimulated && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                            Simulated
                          </span>
                        )}
                      </div>
                      <div className="flex items-center space-x-3">
                        <span className="font-mono text-slate-600 dark:text-slate-300 font-medium">
                          {src.count.toLocaleString()} posts
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                          {srcPct}%
                        </span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  No source metrics recorded yet.
                </p>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <div className="flex items-center space-x-2 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Kafka & Spark: {health?.status || 'Online'}</span>
            </div>
            <button
              onClick={() => onNavigate('sources')}
              className="text-blue-600 dark:text-blue-400 hover:underline font-semibold text-xs cursor-pointer"
            >
              Ingestion Controls →
            </button>
          </div>
        </div>
      </div>

      {/* 3. Bottom Section: Small Recent Posts Preview */}
      <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
              Recent Stream Records Preview
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Processed through Kafka bus, Spark Streaming, and VADER sentiment pipeline.
            </p>
          </div>
          <button
            onClick={() => onNavigate('posts')}
            className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            View all {total > 0 ? `${total.toLocaleString()} ` : ''}posts in Post Explorer →
          </button>
        </div>

        {postsLoading && recentPosts.length === 0 ? (
          <div className="space-y-2 py-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-12 bg-slate-100 dark:bg-slate-800/50 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : recentPosts.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
            <p>No recent posts available.</p>
            <button
              onClick={() => onNavigate('sources')}
              className="mt-2 text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
            >
              Trigger stream ingestion →
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                  <th className="py-2.5 px-3">Sentiment</th>
                  <th className="py-2.5 px-3">Source & Author</th>
                  <th className="py-2.5 px-3">Content Snippet</th>
                  <th className="py-2.5 px-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {recentPosts.map((post, idx) => {
                  const sentiment = post.sentiment?.toLowerCase();
                  const safeSnippet = cleanPostText(post.text || post.title || '');
                  const isSimulated =
                    post.source?.toLowerCase().includes('reddit') ||
                    (post as any).isSimulated;

                  return (
                    <tr key={post.id ? `${post.id}-${idx}` : `recent-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {sentiment === 'positive' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Positive
                          </span>
                        ) : sentiment === 'neutral' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            Neutral
                          </span>
                        ) : sentiment === 'negative' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                            Negative
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            Unclassified
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center space-x-1.5">
                          <span className="font-semibold text-slate-900 dark:text-white capitalize">
                            {post.source}
                          </span>
                          {isSimulated && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                              Simulated
                            </span>
                          )}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 text-[11px]">
                          {post.author ? `@${post.author}` : 'anonymous'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-md">
                        <p className="text-slate-700 dark:text-slate-300 truncate">
                          {safeSnippet || 'No content preview'}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-500 dark:text-slate-400 text-[11px]">
                        {new Date(post.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
