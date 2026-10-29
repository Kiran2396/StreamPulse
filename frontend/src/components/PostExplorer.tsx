import React, { useState } from 'react';
import type { PostItem, PaginationInfo } from '../types/api';

interface PostExplorerProps {
  posts: PostItem[];
  pagination: PaginationInfo;
  loading: boolean;
  error: string | null;
  onPageChange: (newPage: number) => void;
  onLimitChange: (newLimit: number) => void;
  onSearchChange: (search: string) => void;
  onSourceChange: (source: string) => void;
  onSentimentChange: (sentiment: string) => void;
  currentSearch: string;
  currentSource: string;
  currentSentiment: string;
  availableSources: string[];
}

export const PostExplorer: React.FC<PostExplorerProps> = ({
  posts,
  pagination,
  loading,
  error,
  onPageChange,
  onLimitChange,
  onSearchChange,
  onSourceChange,
  onSentimentChange,
  currentSearch,
  currentSource,
  currentSentiment,
  availableSources,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  /**
   * Safely cleans HTML tags for plain-text display without DOM injection.
   */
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

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 sm:p-5 shadow-xs">
      {/* Title & Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center space-x-2">
            <span>Stream Post Explorer</span>
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              ({pagination.total.toLocaleString()} records match)
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Paginated and indexed post records processed via Kafka, Spark, and NLP.
          </p>
        </div>

        {/* Search Input */}
        <div className="flex items-center space-x-2 flex-1 max-w-md">
          <div className="relative w-full">
            <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </span>
            <input
              type="text"
              placeholder="Search post text, author, externalId..."
              value={currentSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              className="w-full pl-9 pr-8 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700/80 rounded-lg text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition"
            />
            {currentSearch && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-white text-xs transition cursor-pointer"
                title="Clear search"
              >
                ✕
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800 text-xs">
        <div className="flex items-center flex-wrap gap-2.5">
          {/* Source Filter */}
          <div className="flex items-center space-x-1.5">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Source:</span>
            <select
              value={currentSource}
              onChange={(e) => onSourceChange(e.target.value)}
              aria-label="Filter by source"
              className="bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1 text-xs focus:outline-none focus:border-blue-500 transition cursor-pointer"
            >
              <option value="">All Sources</option>
              {availableSources.map((src) => (
                <option key={src} value={src}>
                  {src}
                </option>
              ))}
            </select>
          </div>

          {/* Sentiment Filter */}
          <div className="flex items-center space-x-1.5">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Sentiment:</span>
            <select
              value={currentSentiment}
              onChange={(e) => onSentimentChange(e.target.value)}
              aria-label="Filter by sentiment"
              className="bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-md px-2.5 py-1 text-xs focus:outline-none focus:border-blue-500 transition cursor-pointer"
            >
              <option value="">All Sentiments</option>
              <option value="positive">Positive</option>
              <option value="neutral">Neutral</option>
              <option value="negative">Negative</option>
            </select>
          </div>

          {/* Active Filter Clear */}
          {(currentSearch || currentSource || currentSentiment) && (
            <button
              onClick={() => {
                onSearchChange('');
                onSourceChange('');
                onSentimentChange('');
              }}
              className="px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 hover:bg-blue-100 transition cursor-pointer"
            >
              Reset filters ✕
            </button>
          )}
        </div>

        {/* Page Size Selector */}
        <div className="flex items-center space-x-1.5">
          <span className="text-slate-500 dark:text-slate-400 font-medium">Show:</span>
          <select
            value={pagination.limit}
            onChange={(e) => onLimitChange(Number(e.target.value))}
            aria-label="Items per page"
            className="bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 rounded-md px-2 py-1 text-xs focus:outline-none focus:border-blue-500 transition cursor-pointer"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
              <th className="py-2.5 px-3">Sentiment</th>
              <th className="py-2.5 px-3">Source & Author</th>
              <th className="py-2.5 px-3">Content / Text</th>
              <th className="py-2.5 px-3">Topic & Keywords</th>
              <th className="py-2.5 px-3 text-right">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {loading ? (
              [...Array(5)].map((_, i) => (
                <tr key={i} className="animate-pulse">
                  <td className="py-3 px-3">
                    <div className="h-5 bg-slate-200 dark:bg-slate-700/50 rounded w-16" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 bg-slate-200 dark:bg-slate-700/50 rounded w-24 mb-1" />
                    <div className="h-3 bg-slate-100 dark:bg-slate-700/30 rounded w-16" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 bg-slate-200 dark:bg-slate-700/50 rounded w-64 mb-1" />
                    <div className="h-3 bg-slate-100 dark:bg-slate-700/30 rounded w-48" />
                  </td>
                  <td className="py-3 px-3">
                    <div className="h-4 bg-slate-200 dark:bg-slate-700/50 rounded w-20 mb-1" />
                    <div className="h-3 bg-slate-100 dark:bg-slate-700/30 rounded w-32" />
                  </td>
                  <td className="py-3 px-3 text-right">
                    <div className="h-3 bg-slate-200 dark:bg-slate-700/50 rounded w-16 ml-auto" />
                  </td>
                </tr>
              ))
            ) : error ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-rose-600 dark:text-rose-400">
                  <p className="font-semibold">{error}</p>
                  <p className="text-slate-500 dark:text-slate-400 text-xs mt-1">Please verify backend service connection</p>
                </td>
              </tr>
            ) : posts.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-slate-500 dark:text-slate-400">
                  <p className="text-lg mb-1">📭</p>
                  <p className="font-medium text-slate-700 dark:text-slate-300">No posts found matching the specified filters.</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Try adjusting search query, source, or trigger a new ingestion.
                  </p>
                </td>
              </tr>
            ) : (
              posts.map((post, postIdx) => {
                const sentiment = post.sentiment?.toLowerCase();
                const isExpanded = expandedId === post.id;
                const safeText = cleanPostText(post.text || post.title || '');
                const shouldTruncate = safeText.length > 140;
                const isRedditOrMock =
                  post.source?.toLowerCase().includes('reddit') ||
                  post.source?.toLowerCase().includes('mock') ||
                  (post as any).isSimulated;

                return (
                  <tr key={post.id ? `${post.id}-${postIdx}` : `post-${postIdx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                    {/* Sentiment Badge */}
                    <td className="py-3 px-3 align-top whitespace-nowrap">
                      {sentiment === 'positive' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Positive
                        </span>
                      ) : sentiment === 'neutral' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                          Neutral
                        </span>
                      ) : sentiment === 'negative' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                          Negative
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          Unclassified
                        </span>
                      )}
                      {post.confidence !== undefined && (
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-1">
                          conf: {Math.round(post.confidence * 100)}%
                        </div>
                      )}
                    </td>

                    {/* Source & Author + Simulated Provenance Indicator */}
                    <td className="py-3 px-3 align-top whitespace-nowrap">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-semibold text-slate-900 dark:text-white capitalize">
                          {post.source}
                        </span>
                        {isRedditOrMock && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold tracking-wider uppercase bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                            Simulated
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[130px]">
                        {post.author ? `@${post.author}` : 'anonymous'}
                      </div>
                      {post.externalId && (
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono truncate max-w-[130px]" title={post.externalId}>
                          {post.externalId}
                        </div>
                      )}
                    </td>

                    {/* Safe Text Content */}
                    <td className="py-3 px-3 align-top max-w-md">
                      <div className="text-slate-700 dark:text-slate-200 text-xs leading-relaxed">
                        {shouldTruncate && !isExpanded ? (
                          <>
                            <span>{safeText.slice(0, 140)}...</span>
                            <button
                              onClick={() => toggleExpand(post.id)}
                              className="text-blue-600 dark:text-blue-400 hover:underline ml-1 font-medium text-[11px] cursor-pointer"
                            >
                              Show more
                            </button>
                          </>
                        ) : (
                          <>
                            <span>{safeText}</span>
                            {shouldTruncate && (
                              <button
                                onClick={() => toggleExpand(post.id)}
                                className="text-blue-600 dark:text-blue-400 hover:underline ml-1 font-medium text-[11px] cursor-pointer"
                              >
                                Show less
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>

                    {/* Topic & Keywords */}
                    <td className="py-3 px-3 align-top">
                      {post.topic && (
                        <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-500/20 mb-1">
                          {post.topic}
                        </span>
                      )}
                      {post.keywords && post.keywords.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-0.5">
                          {post.keywords.slice(0, 4).map((kw, kwIdx) => (
                            <span
                              key={`${post.id || postIdx}-kw-${kw}-${kwIdx}`}
                              className="px-1.5 py-0.2 rounded text-[10px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                            >
                              #{kw}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Timestamp */}
                    <td className="py-3 px-3 align-top text-right whitespace-nowrap text-slate-600 dark:text-slate-400 text-[11px]">
                      {new Date(post.timestamp).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                      <div className="text-[10px] text-slate-400 dark:text-slate-500">
                        {new Date(post.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {pagination.totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <div>
            Showing{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {(pagination.page - 1) * pagination.limit + 1}
            </span>{' '}
            to{' '}
            <span className="font-semibold text-slate-900 dark:text-white">
              {Math.min(pagination.page * pagination.limit, pagination.total)}
            </span>{' '}
            of <span className="font-semibold text-slate-900 dark:text-white">{pagination.total}</span> posts
          </div>

          <div className="flex items-center space-x-1.5">
            <button
              onClick={() => onPageChange(pagination.page - 1)}
              disabled={pagination.page <= 1 || loading}
              className={`px-2.5 py-1 rounded-md font-medium border text-xs transition ${
                pagination.page <= 1 || loading
                  ? 'border-slate-200 dark:border-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-white shadow-xs cursor-pointer'
              }`}
            >
              Previous
            </button>

            {/* Page number chips */}
            {(() => {
              const total = Math.max(1, pagination.totalPages || 1);
              const current = Math.min(Math.max(1, pagination.page || 1), total);
              const start = Math.max(1, Math.min(current - 2, total - 4));
              const end = Math.min(total, Math.max(start + 4, start));
              const pages: number[] = [];
              for (let p = Math.max(1, start); p <= end; p++) {
                if (!pages.includes(p)) {
                  pages.push(p);
                }
              }

              return pages.map((pageNum) => (
                <button
                  key={`page-chip-${pageNum}`}
                  onClick={() => onPageChange(pageNum)}
                  className={`w-7 h-7 rounded-md text-xs font-semibold transition cursor-pointer ${
                    pagination.page === pageNum
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 shadow-xs'
                  }`}
                >
                  {pageNum}
                </button>
              ));
            })()}

            <button
              onClick={() => onPageChange(pagination.page + 1)}
              disabled={pagination.page >= pagination.totalPages || loading}
              className={`px-2.5 py-1 rounded-md font-medium border text-xs transition ${
                pagination.page >= pagination.totalPages || loading
                  ? 'border-slate-200 dark:border-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-white shadow-xs cursor-pointer'
              }`}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
