import { useCallback, useRef, useState } from "react";
import { listAlerts, acknowledgeAlert } from "../api/alertsApi";
import { AlertFilters } from "../components/alerts/AlertFilters";
import { AlertList } from "../components/alerts/AlertList";
import { Spinner } from "../components/common/Spinner";
import { ErrorState } from "../components/common/ErrorState";
import { useApi } from "../hooks/useApi";

const PAGE_SIZE = 25;
export function AlertsPage() {
  const [onlyOpen, setOnlyOpen] = useState(true);
  const [page, setPage] = useState(0);
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const pending = useRef(new Set<string>());
  const [actionError, setActionError] = useState<string | null>(null);
  const loader = useCallback(() => listAlerts(onlyOpen, PAGE_SIZE, page * PAGE_SIZE), [onlyOpen, page]);
  const { data: alerts, loading, error, refetch } = useApi(loader);

  async function handleAcknowledge(id: string) {
    if (pending.current.has(id)) return;
    pending.current.add(id);
    setPendingIds([...pending.current]);
    setActionError(null);
    try {
      await acknowledgeAlert(id);
      await refetch();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Failed to acknowledge alert");
    } finally {
      pending.current.delete(id);
      setPendingIds([...pending.current]);
    }
  }

  return <div className="page">
    <h1>Alerts</h1>
    <p className="muted">Acknowledging an alert closes it. Recovered conditions close automatically.</p>
    <AlertFilters onlyOpen={onlyOpen} onChangeOnlyOpen={value => { setOnlyOpen(value); setPage(0); }} />
    {error && <ErrorState message={error.message} onRetry={() => void refetch()} />}
    {actionError && <ErrorState message={actionError} />}
    {loading && !alerts ? <Spinner /> : alerts && <div className="panel">
      <AlertList alerts={alerts} pendingIds={pendingIds} onAcknowledge={handleAcknowledge} />
    </div>}
    <nav className="pagination" aria-label="Alert pages">
      <button type="button" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page + 1}</span>
      <button type="button" disabled={loading || !alerts || alerts.length < PAGE_SIZE} onClick={() => setPage(page + 1)}>Next</button>
    </nav>
  </div>;
}
