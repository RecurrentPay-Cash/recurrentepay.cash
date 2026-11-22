import Link from "next/link";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/channel/1", label: "Channel" },
  { href: "/", label: "Learn more" },
  { href: "/docs", label: "Docs" },
  { href: "/settings", label: "Settings" },
  { href: "/login", label: "Sign in" },
];

export default function NavLinks({ mobile = false }: { mobile?: boolean }) {
  return (
    <>
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={
            mobile
              ? "rounded-md px-3 py-2 text-body-sm text-ink-muted hover:bg-paper-muted hover:text-ink"
              : "text-body-sm text-ink-muted hover:text-ink"
          }
        >
          {link.label}
        </Link>
      ))}
    </>
  );
}