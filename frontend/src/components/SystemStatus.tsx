import React from 'react';
import type { HealthResponse } from '../types/api';

interface SystemStatusProps {
  health: HealthResponse | null;
  loading: boolean;
  error: string | null;
}

interface ServiceCardData {
  id: string;
  name: string;
  role: string;
  status: 'online' | 'degraded' | 'offline' | 'unknown' | 'not_configured';
  statusLabel: string;
  detail: string;
  badgeClass: string;
  indicatorClass: string;
}

export const SystemStatus: React.FC<SystemStatusProps> = ({ health, loading, error }) => {
  const getStatusCards = (): ServiceCardData[] => {
    if (!health && error) {
      return [
        {
          id: 'backend',
          name: 'Express Backend',
          role: 'API & Orchestration (Port 5000)',
          status: 'offline',
          statusLabel: 'UNREACHABLE',
          detail: error,
          badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
          indicatorClass: 'bg-rose-500',
        },
        {
          id: 'mongodb',
          name: 'MongoDB 7.0',
          role: 'Document Store (Port 27017)',
          status: 'unknown',
          statusLabel: 'UNKNOWN',
          detail: 'Backend offline',
          badgeClass: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
          indicatorClass: 'bg-slate-400 dark:bg-slate-500',
        },
        {
          id: 'kafka',
          name: 'Apache Kafka 3.7',
          role: 'Event Bus: raw-posts (Port 9092)',
          status: 'unknown',
          statusLabel: 'UNKNOWN',
          detail: 'Backend offline',
          badgeClass: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
          indicatorClass: 'bg-slate-400 dark:bg-slate-500',
        },
        {
          id: 'spark',
          name: 'Spark Streaming',
          role: 'Structured Streaming 3.5.1',
          status: 'unknown',
          statusLabel: 'UNKNOWN',
          detail: 'Backend offline',
          badgeClass: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
          indicatorClass: 'bg-slate-400 dark:bg-slate-500',
        },
        {
          id: 'nlp',
          name: 'NLP ML Service',
          role: 'VADER Sentiment (Port 8000)',
          status: 'unknown',
          statusLabel: 'UNKNOWN',
          detail: 'Backend offline',
          badgeClass: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
          indicatorClass: 'bg-slate-400 dark:bg-slate-500',
        },
        {
          id: 'edge',
          name: 'Edge Collector',
          role: 'SQLite Offline Buffer (edge/)',
          status: 'unknown',
          statusLabel: 'UNKNOWN',
          detail: 'Backend offline',
          badgeClass: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
          indicatorClass: 'bg-slate-400 dark:bg-slate-500',
        },
      ];
    }

    if (!health) {
      return [];
    }

    // 1. Backend
    const backendOnline = health.status === 'ok';
    // 2. MongoDB
    const dbOnline = health.database === 'connected';
    // 3. Kafka
    const kafkaOnline = health.kafka === 'connected';
    // 4. Spark
    const sparkOnline = health.spark === 'connected';
    // 5. NLP Service
    const nlpOnline = health.mlService === 'connected';
    // 6. Edge Collector
    const edgeData = health.edgeCollector;
    const edgeActive = edgeData?.status === 'active';

    return [
      {
        id: 'backend',
        name: 'Express Backend',
        role: 'REST API & Ingestion Router',
        status: backendOnline ? 'online' : 'degraded',
        statusLabel: backendOnline ? 'ONLINE' : 'DEGRADED',
        detail: backendOnline ? 'Port 5000 · Active Probe OK' : 'Degraded Health State',
        badgeClass: backendOnline
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
          : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20',
        indicatorClass: backendOnline ? 'bg-emerald-500' : 'bg-amber-500',
      },
      {
        id: 'mongodb',
        name: 'MongoDB 7.0',
        role: 'Transactional Document Store',
        status: dbOnline ? 'online' : 'offline',
        statusLabel: dbOnline ? 'CONNECTED' : 'DISCONNECTED',
        detail: dbOnline ? 'capstone.posts collection · ping OK' : 'Database connection unavailable',
        badgeClass: dbOnline
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
          : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
        indicatorClass: dbOnline ? 'bg-emerald-500' : 'bg-rose-500',
      },
      {
        id: 'kafka',
        name: 'Apache Kafka 3.7',
        role: 'Event Ingestion Topic: raw-posts',
        status: kafkaOnline ? 'online' : 'offline',
        statusLabel: kafkaOnline ? 'CONNECTED' : 'UNREACHABLE',
        detail: kafkaOnline ? 'localhost:9092 · Broker Active' : 'Broker connection failed',
        badgeClass: kafkaOnline
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
          : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
        indicatorClass: kafkaOnline ? 'bg-emerald-500' : 'bg-rose-500',
      },
      {
        id: 'spark',
        name: 'Spark Streaming',
        role: 'PySpark 3.5.1 Micro-batch Engine',
        status: sparkOnline ? 'online' : 'offline',
        statusLabel: sparkOnline ? 'ACTIVE' : 'OFFLINE',
        detail: sparkOnline ? 'Master Web UI Port 8080 · foreachBatch' : 'Spark master UI unreachable',
        badgeClass: sparkOnline
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
          : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
        indicatorClass: sparkOnline ? 'bg-emerald-500' : 'bg-rose-500',
      },
      {
        id: 'nlp',
        name: 'NLP ML Service',
        role: 'FastAPI + VADER Inference Engine',
        status: nlpOnline ? 'online' : 'offline',
        statusLabel: nlpOnline ? 'ONLINE' : 'UNREACHABLE',
        detail: nlpOnline
          ? `${health.mlModel || 'VADER Sentiment'} · Port 8000`
          : 'Port 8000 unreachable',
        badgeClass: nlpOnline
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
          : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20',
        indicatorClass: nlpOnline ? 'bg-emerald-500' : 'bg-rose-500',
      },
      {
        id: 'edge',
        name: 'Edge Collector',
        role: 'Durable SQLite Offline Buffer',
        status: edgeActive ? 'online' : 'not_configured',
        statusLabel: edgeActive ? 'ACTIVE' : 'NOT CONFIGURED',
        detail: edgeActive && edgeData?.lastSeen
          ? `Last seen: ${new Date(edgeData.lastSeen).toLocaleTimeString()}`
          : 'No edge telemetry recorded',
        badgeClass: edgeActive
          ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/10 dark:text-sky-400 dark:border-sky-500/20'
          : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
        indicatorClass: edgeActive ? 'bg-sky-500' : 'bg-slate-400 dark:bg-slate-500',
      },
    ];
  };

  const cards = getStatusCards();

  return (
    <section className="mb-6">
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center space-x-2">
          <h2 className="text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
            Infrastructure & Microservice Telemetry
          </h2>
          {loading && (
            <span className="text-[11px] text-blue-600 dark:text-blue-400 font-normal">
              (polling health...)
            </span>
          )}
        </div>
        <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
          Cluster Probe Status
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {cards.map((card) => (
          <div
            key={card.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 shadow-xs transition group"
          >
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-slate-900 dark:text-white tracking-tight">
                  {card.name}
                </span>
                <span className={`px-2 py-0.5 text-[10px] font-bold rounded border ${card.badgeClass}`}>
                  {card.statusLabel}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-tight mb-3">
                {card.role}
              </p>
            </div>

            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center space-x-2 text-[10px] text-slate-500 dark:text-slate-400">
              <span
                className={`w-2 h-2 rounded-full flex-shrink-0 ${card.indicatorClass} ${
                  card.status === 'online' ? 'animate-pulse' : ''
                }`}
              />
              <span className="truncate font-mono" title={card.detail}>
                {card.detail}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
