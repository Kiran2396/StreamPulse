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

// Custom Dark Tooltip
const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0];
    return (
      <div className="bg-slate-900 border border-slate-700 px-3 py-2 rounded shadow-xl text-xs">
        <p className="font-semibold text-white">{data.name || data.payload.topic || data.payload.time}</p>
        <p className="text-slate-300 font-mono mt-0.5">Count: <span className="text-indigo-400 font-bold">{data.value}</span></p>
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

  return (
    <section className="mb-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
        {/* Left: Sentiment Distribution Donut Chart */}
        <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-4 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Sentiment Distribution
            </h3>
            <span className="text-[11px] text-slate-400">VADER Model</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {sentimentData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={sentimentData}
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {sentimentData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} stroke="#1e293b" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                  <Legend
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                    formatter={(value) => <span className="text-slate-300">{value}</span>}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-slate-500">No sentiment data available</p>
            )}
          </div>
        </div>

        {/* Center: Post Ingestion Volume Timeline */}
        <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-4 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Ingestion Volume Over Time
            </h3>
            <span className="text-[11px] text-slate-400">Stream Activity</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {volumeData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volumeData} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                  <XAxis
                    dataKey="time"
                    stroke="#94a3b8"
                    tick={{ fontSize: 9, fill: '#94a3b8' }}
                    angle={-25}
                    textAnchor="end"
                  />
                  <YAxis stroke="#94a3b8" tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-slate-500">No stream timeline available</p>
            )}
          </div>
        </div>

        {/* Right: Topic Classification Breakdown */}
        <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-4 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Predicted Topic Categories
            </h3>
            <span className="text-[11px] text-slate-400">Topic Taxonomy</span>
          </div>

          <div className="h-56 w-full flex items-center justify-center">
            {topicData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topicData} layout="vertical" margin={{ top: 10, right: 15, left: 15, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} />
                  <XAxis type="number" stroke="#94a3b8" tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
                  <YAxis
                    type="category"
                    dataKey="topic"
                    stroke="#94a3b8"
                    tick={{ fontSize: 10, fill: '#e2e8f0' }}
                    width={75}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" fill="#38bdf8" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-xs text-slate-500">No classified topics available</p>
            )}
          </div>
        </div>
      </div>

      {/* Bottom: Top Extracted Keywords Word-Cloud / Pill Grid */}
      <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-4">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold text-white uppercase tracking-wider">
              Top Meaningful Keywords
            </span>
            <span className="text-[11px] text-slate-400">
              (Filtered by Stopword Normalizer · Click to filter table)
            </span>
          </div>
          {selectedKeyword && (
            <button
              onClick={() => onSelectKeyword && onSelectKeyword('')}
              className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold"
            >
              Clear filter: &ldquo;{selectedKeyword}&rdquo; ✕
            </button>
          )}
        </div>

        {stats?.topKeywords && stats.topKeywords.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {stats.topKeywords.map((kw) => {
              const isSelected = selectedKeyword?.toLowerCase() === kw.keyword.toLowerCase();
              return (
                <button
                  key={kw.keyword}
                  onClick={() => onSelectKeyword && onSelectKeyword(isSelected ? '' : kw.keyword)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer flex items-center space-x-1.5 border ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-400 shadow-md shadow-blue-500/30'
                      : 'bg-slate-900/80 text-slate-300 hover:text-white border-slate-700 hover:border-slate-500 hover:bg-slate-800'
                  }`}
                >
                  <span>#{kw.keyword}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isSelected ? 'bg-blue-800 text-blue-100' : 'bg-slate-800 text-slate-400'
                  }`}>
                    {kw.count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">No extracted keywords found in recent records.</p>
        )}
      </div>
    </section>
  );
};
