import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "PartnerPulse — Research-led B2B outreach",
    template: "%s · PartnerPulse",
  },
  description:
    "PartnerPulse by BracketzLab turns researched prospects into compliant, human-reviewed B2B outreach — with evidence behind every email.",
  applicationName: "PartnerPulse",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0c1a2e",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans">
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            duration: 4500,
            classNames: { toast: "text-sm" },
          }}
        />
      </body>
    </html>
  );
}
