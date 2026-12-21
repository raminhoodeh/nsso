import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { UIProvider } from "@/components/providers/UIProvider";
import { UserProvider } from "@/components/providers/UserProvider";
import { ProfileProvider } from "@/components/providers/ProfileProvider";
import NSSOTahoeGlassEnvironment from "@/components/providers/NSSOTahoeGlassEnvironment";

import ReferralTracker from "@/components/ReferralTracker";
export const metadata: Metadata = {
  title: "nsso · One name. Every door.",
  description: "The most beautiful way to present yourself online. Unify your personal and professional identity.",
  keywords: ["personal website", "portfolio", "link in bio", "personal branding", "digital identity"],
  authors: [{ name: "nsso" }],
  applicationName: "nsso",
  appleWebApp: { capable: true, title: "nsso", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  openGraph: {
    title: "nsso - Future Proof Yourself",
    description: "The most beautiful way to present yourself online.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

import { NSSO_SITE_THEME } from "@/lib/site-theme";
import { privateProfileSerif } from "@/components/profile/privateProfileFont";
import AuthenticatedLayoutWrapper from "@/components/layout/AuthenticatedLayoutWrapper";
import GlobalTahoeSurfaceBoundary from "@/components/layout/GlobalTahoeSurfaceBoundary";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-nsso-theme={NSSO_SITE_THEME} className={privateProfileSerif.variable} suppressHydrationWarning>
      <body className="antialiased min-h-screen" suppressHydrationWarning>
        {/* UI State Provider */}
        <UIProvider>
          <UserProvider>
            <ProfileProvider>
              <NSSOTahoeGlassEnvironment>
                <ReferralTracker />

                {/* Toast Notifications Provider */}
                <ToastProvider>
                  <GlobalTahoeSurfaceBoundary>
                    <AuthenticatedLayoutWrapper>
                      {children}
                    </AuthenticatedLayoutWrapper>
                  </GlobalTahoeSurfaceBoundary>
                </ToastProvider>
              </NSSOTahoeGlassEnvironment>
            </ProfileProvider>
          </UserProvider>
        </UIProvider>
      </body>
    </html>
  );
}
