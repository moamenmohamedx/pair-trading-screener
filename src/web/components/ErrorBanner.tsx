import { AlertTriangle } from "lucide-react";
import { Button } from "./ui/button";

/** What failed, in plain English, under the top bar; never a browser alert. */
export function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="status" className="flex shrink-0 items-center gap-3 border-b border-danger/40 bg-surface px-4 py-2 text-base">
      <AlertTriangle size={16} className="shrink-0 text-danger" aria-hidden />
      <p className="flex-1">{message}</p>
      <Button onClick={onRetry}>Retry</Button>
    </div>
  );
}
