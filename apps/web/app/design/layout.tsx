import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "Components",
    template: "%s · RecurrentPay.Cash",
  },
};

export default function DesignLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}