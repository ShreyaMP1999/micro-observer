import { useCallback, useState } from "react";
import { getHealthSummary, getRecentAlerts, getServices } from "../api/serviceApi";
import { MetricCard } from "../components/dashboard/MetricCard";
import { ServiceStatusTable } from "../components/dashboard/ServiceStatusTable";
import { AlertsSummary } from "../components/dashboard/AlertsSummary";
import { Spinner } from "../components/common/Spinner";
import { ErrorState } from "../components/common/ErrorState";
import { useApi } from "../hooks/useApi";

export function DashboardPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const loader = useCallback(async () => {
    const [services, summary, alerts] = await Promise.all([
      getServices(), getHealthSummary(), getRecentAlerts(5),
    ]);
    return { services, summary, alerts };
  }, []);
  const { data, loading, error, refetch } = useApi(loader);
  if (loading && !data) return <Spinner />;
  if (!data) return <ErrorState message={error?.message ?? "No data"} onRetry={() => void refetch()} />;
  const { services, summary, alerts } = data;
  const visibleServices = services.filter(service =>
    (status === "all" || service.status === status) &&
    `${service.name} ${service.id} ${service.owner ?? ""}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="page">
      <h1>System Overview</h1>
      <p className="muted">Synthetic demo telemetry · refreshes automatically</p>
      {error && <ErrorState message={`Refresh failed: ${error.message}. Showing last received data.`} onRetry={() => void refetch()} />}
      <div className="dashboard-metrics">
        <MetricCard label="Total services" value={summary.totalServices} />
        <MetricCard label="Healthy" value={summary.healthyCount} />
        <MetricCard label="Degraded" value={summary.degradedCount} />
        <MetricCard label="Down" value={summary.downCount} />
        <MetricCard label="Open alerts" value={summary.openAlertsCount} highlight />
      </div>

      <div className="dashboard-layout">
        <div className="dashboard-layout__main">
          <div className="filters">
            <label>Search services
              <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, ID, or owner" />
            </label>
            <label>Status
              <select value={status} onChange={event => setStatus(event.target.value)}>
                <option value="all">All statuses</option>
                <option value="healthy">Healthy</option>
                <option value="degraded">Degraded</option>
                <option value="down">Down</option>
              </select>
            </label>
          </div>
          {visibleServices.length ? <ServiceStatusTable services={visibleServices} /> :
            <div className="panel">No services match these filters.</div>}
        </div>
        <div className="dashboard-layout__side">
          <AlertsSummary alerts={alerts} />
        </div>
      </div>
    </div>
  );
}
