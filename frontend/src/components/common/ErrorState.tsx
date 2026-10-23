export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div className="error-state" role="alert">
    <p>{message}</p>
    {onRetry && <button type="button" onClick={onRetry}>Retry</button>}
  </div>;
}
