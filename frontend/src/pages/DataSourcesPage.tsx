import React from 'react';
import { PageHeader } from '../components/PageHeader';
import { IngestionPanel } from '../components/IngestionPanel';
import type { HealthResponse } from '../types/api';

interface DataSourcesPageProps {
  health: HealthResponse | null;
  onIngestionComplete: () => void;
}

export const DataSourcesPage: React.FC<DataSourcesPageProps> = ({
  health,
  onIngestionComplete,
}) => {
  return (
    <div className="space-y-6">
      <PageHeader
        badge="Connectors & Ingestion"
        title="Data Sources & Stream Ingestion Hub"
        description="Trigger live stream data ingestion across supported sources, inspect continuous scheduler health, and run verified demonstration pipelines."
      />

      {/* Embedded IngestionPanel Component */}
      <IngestionPanel
        health={health}
        onIngestionComplete={onIngestionComplete}
      />
    </div>
  );
};
