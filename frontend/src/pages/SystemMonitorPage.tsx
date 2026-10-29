import React from 'react';
import { PageHeader } from '../components/PageHeader';
import { SystemStatus } from '../components/SystemStatus';
import type { HealthResponse } from '../types/api';

interface SystemMonitorPageProps {
  health: HealthResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh?: () => void;
}

export const SystemMonitorPage: React.FC<SystemMonitorPageProps> = ({
  health,
  loading,
  error,
  onRefresh,
}) => {
  return (
    <div className="space-y-6">
      <PageHeader
        badge="Cluster Telemetry"
        title="System Monitor & Pipeline Health"
        description="Real-time connectivity and status diagnostics for Kafka message brokers, Spark Streaming nodes, MongoDB replica cluster, and Python VADER NLP service."
        actions={
          onRefresh && (
            <button
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition cursor-pointer"
            >
              Refresh Health Status
            </button>
          )
        }
      />

      {/* Embedded SystemStatus Component */}
      <SystemStatus
        health={health}
        loading={loading}
        error={error}
      />
    </div>
  );
};
