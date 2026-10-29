import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import type { AnalyticsStats, PostItem } from '../types/api';
import { useTheme } from '../context/ThemeContext';

interface ChartsSectionProps {
  stats: AnalyticsStats | null;
  posts: PostItem[];
  onSelectKeyword?: (keyword: string) => void;
  selectedKeyword?: string;
}

const SENTIMENT_COLORS: Record<string, string> = {
  Positive: '#10b981', // emerald-500
  Neutral: '#64748b',  // slate-500
  Negative: '#f43f5e', // rose-500
  Unclassified: '#f59e0b', // amber-500
};

// Adaptive Tooltip for Light & Dark Themes
const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0];
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-lg shadow-xl text-xs">
        <p className="font-semibold text-slate-900 dark:text-white">{data.name || data.payload.topic || data.payload.time}</p>
        <p className="text-slate-600 dark:text-slate-300 font-mono mt-0.5">
          Count: <span className="text-indigo-600 dark:text-indigo-400 font-bold">{data.value}</span>
        </p>
      </div>
    );
  }
  return null;
};

export const ChartsSection: React.FC<ChartsSectionProps> = ({
  stats,
  posts,
  onSelectKeyword,
  selectedKeyword,
}) => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // 1. Data for Sentiment Donut Chart
  const sentimentData = stats
    ? [
        { name: 'Positive', value: stats.sentiment.positive, color: SENTIMENT_COLORS.Positive },
        { name: 'Neutral', value: stats.sentiment.neutral, color: SENTIMENT_COLORS.Neutral },
        { name: 'Negative', value: stats.sentiment.negative, color: SENTIMENT_COLORS.Negative },
        { name: 'Unclassified', value: stats.sentiment.unclassified, color: SENTIMENT_COLORS.Unclassified },
      ].filter((item) => item.value > 0)
    : [];

  // 2. Data for Post Volume Over Time (Hourly / Daily aggregation from loaded posts)
  const computeVolumeTimeline = () => {
    if (!posts || posts.length === 0) return [];

    const buckets: Record<string, number> = {};
    const sortedPosts = [...posts].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    for (const p of sortedPosts) {
      if (!p.timestamp) continue;
      const d = new Date(p.timestamp);
      const key = `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:00`;
      buckets[key] = (buckets[key] || 0) + 1;
    }

    return Object.entries(buckets).map(([time, count]) => ({
      time,
      count,
    }));
  };

  const volumeData = computeVolumeTimeline();

  // 3. Data for Topic Distribution Chart
  const topicData = stats?.topics && stats.topics.length > 0
    ? stats.topics.map((t) => ({
        topic: t.topic.charAt(0).toUpperCase() + t.topic.slice(1),
        count: t.count,
      }))
    : [];

  const axisStroke = isDark ? '#94a3b8' : '#64748b';
  const gridStroke = isDark ? '#334155' : '#e2e8f0';

  return (
    <section className="mb-6 space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Sentiment Distribution Donut Chart */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 sm:p-5 flex flex-col shadow-xs">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                Sentiment Distribution
              </h3>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">VADER NLP Classification</p>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20">
              Live Donut
            </span>
          </div>

          <div className="h-60 w-full flex items-center justify-center">
            {sentimentData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sentimentData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {sentimentData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.color}
                        stroke={isDark ? '#0f172a' : '#ffffff'}
                        strokeWidth={2}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                  <Legend
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                    formatter={(value) => (
                      <span className="text-slate-600 dark:text-slate-300 font-medium">{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">No sentiment data available</p>
            )}
          </div>
        </div>

        {/* Center: Post Ingestion Volume Timeline */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 sm:p-5 flex flex-col shadow-xs">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                Ingestion Volume Over Time
              </h3>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Stream Batch Distribution</p>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20">
              Temporal Activity
            </span>
          </div>

          <div className="h-60 w-full flex items-center justify-center">
            {volumeData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeData} margin={{ top: 10, right: 10, left: -20, bottom: 25 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="time"
                    stroke={axisStroke}
                    tick={{ fontSize: 9, fill: axisStroke }}
                    angle={-25}
                    textAnchor="end"
                  />
                  <YAxis stroke={axisStroke} tick={{ fontSize: 10, fill: axisStroke }} allowDecimals={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" fill={isDark ? '#6366f1' : '#4f46e5'} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">No stream timeline available</p>
            )}
          </div>
        </div>

        {/* Right: Topic Classification Breakdown */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 sm:p-5 flex flex-col shadow-xs">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                Predicted Topic Categories
              </h3>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Taxonomy Classification</p>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-500/20">
              NLP Topics
            </span>
          </div>

          <div className="h-60 w-full flex items-center justify-center">
            {topicData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topicData} layout="vertical" margin={{ top: 10, right: 15, left: 15, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis type="number" stroke={axisStroke} tick={{ fontSize: 10, fill: axisStroke }} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="topic"
                    stroke={axisStroke}
                    tick={{ fontSize: 10, fill: isDark ? '#e2e8f0' : '#334155' }}
                    width={75}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" fill={isDark ? '#38bdf8' : '#0284c7'} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">No classified topics available</p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom: Top Extracted Keywords Word-Cloud / Pill Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center space-x-2">
            <h3 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
              Top Meaningful Keywords
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              (Filtered by Stopword Normalizer · Click to select)
            </span>
          </div>
          {selectedKeyword && (
            <button
              onClick={() => onSelectKeyword && onSelectKeyword('')}
              className="text-[11px] text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 font-semibold transition cursor-pointer"
            >
              Clear filter: &ldquo;{selectedKeyword}&rdquo; ✕
            </button>
          )}
        </div>

        {stats?.topKeywords && stats.topKeywords.length > 0 ? (
          <div className="flex flex-wrap gap-2 max-w-full">
            {stats.topKeywords.map((kw, idx) => {
              const isSelected = selectedKeyword?.toLowerCase() === kw.keyword.toLowerCase();
              return (
                <button
                  key={`${kw.keyword}-${idx}`}
                  onClick={() => onSelectKeyword && onSelectKeyword(isSelected ? '' : kw.keyword)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer flex items-center space-x-1.5 border ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                  }`}
                >
                  <span className="truncate max-w-[150px]">#{kw.keyword}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                      isSelected
                        ? 'bg-blue-800 text-blue-100'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {kw.count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">No extracted keywords found in recent records.</p>
        )}
      </div>
    </section>
  );
};
