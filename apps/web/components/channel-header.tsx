import { ReactNode } from "react";

export default function ChannelHeader({
  title,
  description,
  cover,
  action,
}: {
  title: string;
  description?: string;
  cover?: string;
  action?: ReactNode;
}) {
  return (
    <div>
      <div className="relative h-36 overflow-hidden rounded-xl sm:h-48">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="bg-current-gradient h-full w-full" />
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-display text-ink">{title}</h1>
          {description && (
            <p className="mt-1 max-w-2xl text-body text-ink-muted">{description}</p>
          )}
        </div>
        {action}
      </div>
    </div>
  );
}