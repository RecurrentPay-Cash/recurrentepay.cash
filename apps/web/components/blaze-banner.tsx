import { ArrowUpRight } from "lucide-react";
import CopyableAddress from "./copyable-address";

const PRESENTATION_URL =
  "https://docs.google.com/presentation/d/1yvm4mbfx-Tpw96QgoTdkPIcE6xmuTDBXMo6p2oB3u0Q/edit?usp=sharing";
const REPO_URL = "https://github.com/RecurrentPay-Cash/recurrentepay.cash";
const OLD_REPO_URL =
  "https://github.com/RecurrentPay-Cash/recurrentepay.cash-prework";
const PREWORK_DEMO_URL =
  "https://github.com/RecurrentPay-Cash/recurrentepay.cash-prework#no-demo-of-the-pre-work--and-why";

const DEMO_URL = process.env.NEXT_PUBLIC_DEMO_URL ?? "http://localhost:3000";
const VIDEO_URL = process.env.NEXT_PUBLIC_VIDEO_URL;
const SUBMISSION_URL = process.env.NEXT_PUBLIC_SUBMISSION_URL;
const EMBER_ADDRESS =
  process.env.NEXT_PUBLIC_EMBER_ADDRESS ??
  "bitcoincash:zp9jwenat5f3umssesrfxw4udhqh2z5gxvlk8rlu8c";

function BannerLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-0.5 text-cyan-300 hover:text-white"
    >
      {label}
      <ArrowUpRight className="h-3 w-3" />
    </a>
  );
}

export default function BlazeBanner() {
  return (
    <div className="bg-[#0B0F0E] text-white/80">
      <div className="mx-auto max-w-6xl px-6 py-2.5 text-[12px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center rounded-pill bg-white/5 px-2 py-0.5 text-label uppercase tracking-wide text-green-300">
            BCH BLAZE 2026
          </span>
          <nav className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <BannerLink href={PRESENTATION_URL} label="Presentation" />
            <BannerLink href={DEMO_URL} label="Live demo" />
            <BannerLink href={REPO_URL} label="GitHub" />
            {VIDEO_URL && (
              <BannerLink href={VIDEO_URL} label="Demo video" />
            )}
            {SUBMISSION_URL && (
              <BannerLink href={SUBMISSION_URL} label="Submission" />
            )}
          </nav>
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span className="text-white/70">EMBER2026 donations:</span>
            <CopyableAddress value={EMBER_ADDRESS} />
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/15 pt-1.5 text-white/80">
          <span>
            <strong className="font-medium text-white/90">
              Pre-existing work (Nov 10–13):
            </strong>{" "}
            contracts + tests, forked at kickoff. Everything else built during
            BLAZE.
          </span>
          <BannerLink href={OLD_REPO_URL} label="old repo" />
          <BannerLink
            href={PREWORK_DEMO_URL}
            label="pre-work demo (no live demo — why)"
          />
        </div>
      </div>
    </div>
  );
}