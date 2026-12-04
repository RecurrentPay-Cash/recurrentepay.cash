import Link from "next/link";
import Navbar from "@/components/navbar";

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Navbar />
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-10 lg:grid-cols-[14rem_1fr]">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <nav className="space-y-1 text-body-sm">
            <Link
              href="/docs"
              className="block rounded-md px-3 py-2 text-ink-muted hover:bg-paper-muted hover:text-ink"
            >
              Docs home
            </Link>
            <Link
              href="/docs/manual"
              className="block rounded-md px-3 py-2 text-ink-muted hover:bg-paper-muted hover:text-ink"
            >
              User manual
            </Link>
            <Link
              href="/docs/technical"
              className="block rounded-md px-3 py-2 text-ink-muted hover:bg-paper-muted hover:text-ink"
            >
              Technical overview
            </Link>
          </nav>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}