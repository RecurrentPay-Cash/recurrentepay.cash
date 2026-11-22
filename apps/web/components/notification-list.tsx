import { AlertTriangle, Bell, CheckCircle2 } from "lucide-react";
import Card from "./ui/card";
import { cn } from "@/lib/cn";

export interface Notice {
  id: string;
  kind: "success" | "warning" | "info";
  title: string;
  detail?: string;
  time: string;
}

const icons = {
  success: CheckCircle2,
  warning: AlertTriangle,
  info: Bell,
};

const colors: Record<Notice["kind"], string> = {
  success: "text-green-800 dark:text-green-300",
  warning: "text-[#8a5a00] dark:text-[#f5c66b]",
  info: "text-cyan-700 dark:text-cyan-200",
};

export default function NotificationList({ notices }: { notices: Notice[] }) {
  return (
    <Card className="p-5">
      <h2 className="text-title text-ink">Notifications</h2>
      {notices.length === 0 ? (
        <p className="mt-3 text-body-sm text-ink-muted">
          No notifications yet — pulls, config changes, and proposals appear
          here.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {notices.map((notice) => {
            const Icon = icons[notice.kind];
            return (
              <li key={notice.id} className="flex gap-3 text-body-sm">
                <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", colors[notice.kind])} />
                <div>
                  <p className="text-ink">{notice.title}</p>
                  {notice.detail && (
                    <p className="text-ink-muted">{notice.detail}</p>
                  )}
                  <p className="text-body-sm text-ink-subtle">{notice.time}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}