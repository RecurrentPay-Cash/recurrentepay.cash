import Link from "next/link";
import ThemeToggle from "@/app/theme-toggle";
import WizardConnectButton from "./wizard-connect-button";
import NotificationBell from "./notification-bell";
import NavLinks from "./nav-links";
import MobileMenu from "./mobile-menu";

export default function Navbar() {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-canvas/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3">
        <Link href="/dashboard" className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/recurrentpay-cash-iso.svg"
            width={36}
            height={36}
            alt=""
          />
          <span className="font-display text-title text-current-gradient">
            RecurrentPay.Cash
          </span>
        </Link>

        <nav className="hidden items-center gap-3 md:flex">
          <NavLinks />
          <NotificationBell />
          <ThemeToggle />
          <WizardConnectButton />
        </nav>

        <MobileMenu>
          <WizardConnectButton className="w-full justify-center" />
          <div className="my-1 h-px bg-border" />
          <div className="flex flex-col">
            <NavLinks mobile />
          </div>
          <div className="my-1 h-px bg-border" />
          <div className="flex items-center gap-2 px-1">
            <NotificationBell />
            <ThemeToggle />
          </div>
        </MobileMenu>
      </div>
    </header>
  );
}