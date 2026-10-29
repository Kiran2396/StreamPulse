import React from 'react';
import { PageHeader } from '../components/PageHeader';
import { ChartsSection } from '../components/ChartsSection';
import type { AnalyticsStats, PostItem } from '../types/api';
import type { PageId } from '../types/navigation';

interface AnalyticsPageProps {
  stats: AnalyticsStats | null;
  posts: PostItem[];
  onSelectKeyword?: (keyword: string) => void;
  selectedKeyword?: string;
  onNavigate?: (page: PageId) => void;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  stats,
  posts,
  onSelectKeyword,
  selectedKeyword,
  onNavigate,
}) => {
  return (
    <div className="space-y-6">
      <PageHeader
        badge="Machine Learning Insights"
        title="Analytics & Sentiment Intelligence"
        description="Comprehensive sentiment distributions via VADER NLP, stream ingestion volume timeline, predicted topic categories, and stopword-normalized keyword extractions."
        actions={
          onNavigate && (
            <button
              onClick={() => onNavigate('posts')}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
            >
              Open Post Explorer →
            </button>
          )
        }
      />

      {/* Selected Keyword Banner */}
      {selectedKeyword && onNavigate && (
        <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2 text-blue-800 dark:text-blue-300">
            <span>Filter Active:</span>
            <span className="font-bold px-2 py-0.5 rounded bg-blue-600 text-white">
              #{selectedKeyword}
            </span>
          </div>
          <button
            onClick={() => onNavigate('posts')}
            className="font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Search posts with this keyword in Post Explorer →
          </button>
        </div>
      )}

      {/* Reusable Visualizations: Sentiment Donut, Ingestion Timeline, Topics, Keyword Cloud */}
      <ChartsSection
        stats={stats}
        posts={posts}
        onSelectKeyword={onSelectKeyword}
        selectedKeyword={selectedKeyword}
      />
    </div>
  );
};
