import { AlertTriangle, Info } from "lucide-react";
import { Button } from "./ui/button";
import { Tooltip } from "./ui/tooltip";

/**
 * What failed, in plain English, under the top bar; never a browser alert. The technical
 * reason, when there is one, is a hover (or keyboard focus) away.
 */
export function ErrorBanner({ message, detail, onRetry }: { message: string; detail?: string; onRetry: () => void }) {
  return (
    <div role="status" className="flex shrink-0 items-center gap-3 border-b border-danger/40 bg-surface px-4 py-2 text-base">
      <AlertTriangle size={16} className="shrink-0 text-danger" aria-hidden />
      <p className="flex-1">{message}</p>
      {detail && (
        <Tooltip content={<span className="num">{detail}</span>}>
          <Button variant="ghost" className="px-2" aria-label="Technical details">
            <Info size={14} aria-hidden />
          </Button>
        </Tooltip>
      )}
      <Button onClick={onRetry}>Retry</Button>
    </div>
  );
}
