import Link from "next/link";
import ThemeToggle from "@/app/theme-toggle";
import NetworkSelect from "./network-select";
import WizardConnectButton from "./wizard-connect-button";
import NotificationBell from "./notification-bell";
import MobileMenu from "./mobile-menu";

/** Demo shell navbar — adds the demo badge and network switcher. */
export default function DemoNavbar() {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-canvas/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3">
        <div className="flex items-center gap-3">
          <Link href="/demo" className="flex items-center gap-2">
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
          <span className="rounded-pill bg-cyan-50 px-2 py-0.5 text-label uppercase text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-200">
            Demo
          </span>
        </div>

        <nav className="hidden items-center gap-3 md:flex">
          <NetworkSelect />
          <NotificationBell />
          <ThemeToggle />
          <WizardConnectButton />
        </nav>

        <MobileMenu>
          <WizardConnectButton className="w-full justify-center" />
          <div className="my-1 h-px bg-border" />
          <div className="px-1 py-1">
            <NetworkSelect />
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