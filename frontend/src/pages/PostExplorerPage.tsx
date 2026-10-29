import React from 'react';
import { PageHeader } from '../components/PageHeader';
import { PostExplorer } from '../components/PostExplorer';
import type { PostItem, PaginationInfo } from '../types/api';

interface PostExplorerPageProps {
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

export const PostExplorerPage: React.FC<PostExplorerPageProps> = ({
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
  return (
    <div className="space-y-6">
      <PageHeader
        badge="Record Feed"
        title="Stream Post Explorer"
        description="Search, filter, and inspect paginated streaming posts across all active and supported data sources."
      />

      {/* Embedded PostExplorer Component */}
      <PostExplorer
        posts={posts}
        pagination={pagination}
        loading={loading}
        error={error}
        onPageChange={onPageChange}
        onLimitChange={onLimitChange}
        onSearchChange={onSearchChange}
        onSourceChange={onSourceChange}
        onSentimentChange={onSentimentChange}
        currentSearch={currentSearch}
        currentSource={currentSource}
        currentSentiment={currentSentiment}
        availableSources={availableSources}
      />
    </div>
  );
};
