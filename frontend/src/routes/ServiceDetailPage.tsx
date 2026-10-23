import { useCallback } from "react";
import { useParams } from "react-router-dom";
import { getServiceById } from "../api/serviceApi";
import { getMetricsForService } from "../api/metricsApi";
import { getLogsForService } from "../api/logsApi";
import { ServiceHeader } from "../components/service/ServiceHeader";
import { MetricsOverview } from "../components/service/MetricsOverview";
import { LogsPanel } from "../components/service/LogsPanel";
import { Spinner } from "../components/common/Spinner";
import { ErrorState } from "../components/common/ErrorState";
import { useApi } from "../hooks/useApi";

export function ServiceDetailPage() {
  const { serviceId = "" } = useParams<{ serviceId: string }>();
  const loader = useCallback(async () => {
    const [service, metrics, logs] = await Promise.all([
      getServiceById(serviceId), getMetricsForService(serviceId),
      getLogsForService(serviceId, { limit: 50 }),
    ]);
    return { service, metrics, logs };
  }, [serviceId]);
  const { data, loading, error, refetch } = useApi(loader);
  if (loading && !data) return <Spinner />;
  if (!data) return <ErrorState message={error?.message ?? "Service not found"} onRetry={() => void refetch()} />;
  const { service, metrics, logs } = data;

  return (
    <div className="page">
      {error && <ErrorState message={`Refresh failed: ${error.message}. Showing last received data.`} onRetry={() => void refetch()} />}
      <ServiceHeader service={service} />
      <MetricsOverview snapshots={metrics} />
      <LogsPanel logs={logs} />
    </div>
  );
}
