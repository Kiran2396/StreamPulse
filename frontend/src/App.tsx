import { useEffect, useState, useCallback, useRef } from 'react';
import { apiService } from './services/api';
import type { HealthResponse, PostItem, PaginationInfo, AnalyticsStats } from './types/api';

import { Navbar } from './components/Navbar';
import { SystemStatus } from './components/SystemStatus';
import { IngestionPanel } from './components/IngestionPanel';
import { AnalyticsKPIs } from './components/AnalyticsKPIs';
import { ChartsSection } from './components/ChartsSection';
import { PostExplorer } from './components/PostExplorer';

function App() {
  // 1. Health state
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState<boolean>(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  // 2. Analytics & Posts state
  const [stats, setStats] = useState<AnalyticsStats | null>(null);
  const [statsLoading, setStatsLoading] = useState<boolean>(true);

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [postsLoading, setPostsLoading] = useState<boolean>(true);
  const [postsError, setPostsError] = useState<string | null>(null);

  const [pagination, setPagination] = useState<PaginationInfo>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 0,
  });

  // 3. Filters
  const [search, setSearch] = useState<string>('');
  const [source, setSource] = useState<string>('');
  const [sentiment, setSentiment] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [limit, setLimit] = useState<number>(20);

  // 4. Polling & Refresh
  const [refreshInterval, setRefreshInterval] = useState<number>(10000); // 10s default
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Debounced search ref
  const searchTimeoutRef = useRef<any>(null);
  // Concurrency guard ref to prevent overlapping requests
  const isFetchingPostsRef = useRef<boolean>(false);

  // Fetch Health
  const fetchHealth = useCallback(async () => {
    try {
      const res = await apiService.getHealth();
      if (res.success && res.data) {
        setHealth(res.data);
        setHealthError(null);
      } else {
        setHealthError(res.message || 'Health check returned degraded status');
      }
    } catch (err: any) {
      setHealth(null);
      setHealthError(err?.message || 'Backend service unreachable (port 5000)');
    } finally {
      setHealthLoading(false);
    }
  }, []);

  // Fetch Aggregated Stats
  const fetchStats = useCallback(async () => {
    try {
      setStatsLoading(true);
      const res = await apiService.getStats();
      if (res.success && res.data) {
        setStats(res.data);
      }
    } catch (err) {
      console.warn('Could not fetch aggregate stats:', err);
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // Fetch Posts with concurrency protection and silent background refresh option
  const fetchPosts = useCallback(async (isSilent: boolean = false) => {
    if (isFetchingPostsRef.current) return;
    isFetchingPostsRef.current = true;

    try {
      if (!isSilent) {
        setPostsLoading(true);
      }
      setPostsError(null);
      const res = await apiService.getPosts({
        page,
        limit,
        source: source || undefined,
        sentiment: sentiment || undefined,
        search: search.trim() || undefined,
      });
      setPosts(res.data);
      setPagination(res.pagination);
    } catch (err: any) {
      if (!isSilent) {
        setPosts([]);
      }
      setPostsError(err.message || 'Failed to fetch posts');
    } finally {
      setPostsLoading(false);
      isFetchingPostsRef.current = false;
    }
  }, [page, limit, source, sentiment, search]);

  // Master refresh function
  const refreshAll = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.allSettled([fetchHealth(), fetchStats(), fetchPosts(false)]);
    setLastUpdated(new Date());
    setIsRefreshing(false);
  }, [fetchHealth, fetchStats, fetchPosts]);

  // Initial load
  useEffect(() => {
    let ignore = false;
    const init = async () => {
      if (!ignore) {
        await refreshAll();
      }
    };
    init();
    return () => {
      ignore = true;
    };
  }, [refreshAll]);

  // Polling setup with cleanup (uses silent refresh so table doesn't flicker)
  useEffect(() => {
    if (refreshInterval <= 0) return;

    const timer = setInterval(() => {
      // Background silent refresh
      fetchHealth();
      fetchStats();
      fetchPosts(true);
      setLastUpdated(new Date());
    }, refreshInterval);

    return () => clearInterval(timer);
  }, [refreshInterval, fetchHealth, fetchStats, fetchPosts]);

  // Handle Search Input Change with local debounce
  const handleSearchChange = (val: string) => {
    setSearch(val);
    setPage(1); // reset to page 1 on search
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
  };

  const handleSourceChange = (val: string) => {
    setSource(val);
    setPage(1);
  };

  const handleSentimentChange = (val: string) => {
    setSentiment(val);
    setPage(1);
  };

  const handleLimitChange = (val: number) => {
    setLimit(val);
    setPage(1);
  };

  const handleKeywordSelect = (kw: string) => {
    setSearch(kw);
    setPage(1);
  };

  // Derive available sources for filter, ensuring known sources are selectable
  const availableSources = Array.from(
    new Set([
      'hacker-news',
      'youtube',
      'reddit',
      ...(stats?.sources ? stats.sources.map((s) => s.source) : ['edge-collector']),
    ])
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* 1. Header / Navbar */}
      <Navbar
        onRefresh={refreshAll}
        isLoading={isRefreshing || healthLoading}
        refreshInterval={refreshInterval}
        onIntervalChange={setRefreshInterval}
        lastUpdated={lastUpdated}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {/* 2. Infrastructure & Component Status Cards */}
        <SystemStatus health={health} loading={healthLoading} error={healthError} />

        {/* 3. Ingestion Controls */}
        <IngestionPanel onIngestionComplete={refreshAll} health={health} />

        {/* 4. Analytics KPIs */}
        <AnalyticsKPIs stats={stats} loading={statsLoading} />

        {/* 5. Recharts Sentiment, Timeline, Topics, and Keywords */}
        <ChartsSection
          stats={stats}
          posts={posts}
          onSelectKeyword={handleKeywordSelect}
          selectedKeyword={search}
        />

        {/* 6. Post Explorer Table */}
        <PostExplorer
          posts={posts}
          pagination={pagination}
          loading={postsLoading}
          error={postsError}
          onPageChange={setPage}
          onLimitChange={handleLimitChange}
          onSearchChange={handleSearchChange}
          onSourceChange={handleSourceChange}
          onSentimentChange={handleSentimentChange}
          currentSearch={search}
          currentSource={source}
          currentSentiment={sentiment}
          availableSources={availableSources}
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-4 text-center text-xs text-slate-500">
        <p>Capstone Project · Distributed Real-Time Streaming & NLP Pipeline (Phases 1–9)</p>
        <p className="text-[11px] text-slate-600 mt-0.5">
          React 19 · Vite 8 · Tailwind CSS · PySpark 3.5.1 · Kafka 3.7 · VADER NLP · SQLite Edge
        </p>
      </footer>
    </div>
  );
}

export default App;
