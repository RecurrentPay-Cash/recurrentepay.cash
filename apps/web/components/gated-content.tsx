import { ReactNode } from "react";
import { Lock, Unlock } from "lucide-react";
import Card from "./ui/card";

/** Content gated by an active subscription (text only for the MVP demo). */
export default function GatedContent({
  unlocked,
  lockedMessage = "Subscribe to unlock this content.",
  children,
}: {
  unlocked: boolean;
  lockedMessage?: string;
  children: ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-label uppercase text-ink-subtle">
        {unlocked ? (
          <Unlock className="h-4 w-4" />
        ) : (
          <Lock className="h-4 w-4" />
        )}
        Members-only
      </div>
      {unlocked ? (
        <div className="mt-3 space-y-2 text-body text-ink">{children}</div>
      ) : (
        <p className="mt-3 text-body-sm text-ink-muted">{lockedMessage}</p>
      )}
    </Card>
  );
}