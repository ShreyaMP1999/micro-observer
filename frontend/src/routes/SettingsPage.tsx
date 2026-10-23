import { useCallback } from "react";
import { apiClient } from "../api/client";
import { API_BASE_URL } from "../config";
import { useApi } from "../hooks/useApi";
import { ErrorState } from "../components/common/ErrorState";
import { Spinner } from "../components/common/Spinner";

interface RuntimeSettings {
  simulator_enabled: boolean;
  simulator_interval_seconds: number;
  retention_hours: number;
  data_source: string;
}
export function SettingsPage() {
  const loader = useCallback(async () => {
    const [settings, health] = await Promise.all([
      apiClient.get<RuntimeSettings>("/settings"), apiClient.get<{status: string}>("/health"),
    ]);
    return { settings: settings.data, health: health.data };
  }, []);
  const { data, loading, error, refetch } = useApi(loader);
  return <div className="page">
    <h1>Settings & connection</h1>
    <p className="muted">Runtime configuration is managed through the backend environment.</p>
    {loading && !data && <Spinner />}
    {error && <ErrorState message={error.message} onRetry={() => void refetch()} />}
    {data && <div className="panel">
      <dl className="settings-list">
        <dt>API address</dt><dd>{API_BASE_URL || "Same origin"}</dd>
        <dt>Connection</dt><dd>{error ? "Unavailable; showing last received settings" : data.health.status}</dd>
        <dt>Data source</dt><dd>{data.settings.data_source} demo telemetry</dd>
        <dt>Simulator</dt><dd>{data.settings.simulator_enabled ? "Enabled" : "Disabled"}</dd>
        <dt>Sample interval</dt><dd>{data.settings.simulator_interval_seconds} seconds</dd>
        <dt>History retention</dt><dd>{data.settings.retention_hours} hours</dd>
      </dl>
      <p>CPU alerts above 85%; error alerts above 5 errors/minute.</p>
      <p>Open incidents remain available until they recover or are acknowledged.</p>
    </div>}
  </div>;
}
