import type { Metadata } from "next";
import Navbar from "@/components/navbar";
import SettingsView from "@/components/settings-view";

export default function SettingsPage() {
  return (
    <>
      <Navbar />
      <main>
        <SettingsView />
      </main>
    </>
  );
}

export const metadata: Metadata = { title: "Settings" };