import type { Metadata } from "next";
import { Poppins, Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import BlazeBanner from "@/components/blaze-banner";
import AppFooter from "@/components/app-footer";
import { ToastProvider } from "@/components/ui/toast";
import { WalletProvider } from "@/components/wallet-provider";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "RecurrentPay.Cash",
    template: "%s · RecurrentPay.Cash",
  },
  description: "Recurring stable-value payments, settled in BCH or stablecoins.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={`${poppins.variable} ${inter.variable}`}>
      <body className="flex min-h-dvh flex-col font-body">
        <Script
          id="theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var p=new URLSearchParams(location.search).get('theme');var t=localStorage.getItem('theme');var dark;if(p==='dark'||p==='light'){dark=p==='dark';}else{dark=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);}if(dark){document.documentElement.classList.add('dark');}}catch(e){}})();",
          }}
        />
        <WalletProvider>
          <ToastProvider>
            <BlazeBanner />
            <div className="flex flex-1 flex-col">{children}</div>
            <AppFooter />
          </ToastProvider>
        </WalletProvider>
      </body>
    </html>
  );
}