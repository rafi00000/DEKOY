import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Manrope, Noto_Sans_Bengali } from "next/font/google";
import "./globals.css";
import { NavigationProgress } from "@/components/motion/NavigationProgress";
import { WelcomeAnimation } from "@/components/motion/WelcomeAnimation";
import { Toaster } from "@/components/ui/sonner";
import { SITE_CONFIG } from "@/config/site";
import { cn } from "@/lib/utils";

const WELCOME_BOOTSTRAP_SCRIPT =
  `(function(){try{if(location.pathname==="/"&&!sessionStorage.getItem("dekoy:welcome-seen")&&!matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.dataset.dekoyWelcome="pending";}}catch(e){}})();`;

const manrope = Manrope({
  variable: "--app-font-sans",
  subsets: ["latin"],
  display: "swap",
});

const notoBengali = Noto_Sans_Bengali({
  variable: "--app-font-bengali",
  subsets: ["bengali"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.url),
  title: {
    default: `${SITE_CONFIG.name} — Contemporary Fashion`,
    template: `%s — ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.description,
  openGraph: {
    siteName: SITE_CONFIG.name,
    type: "website",
    title: `${SITE_CONFIG.name} — Contemporary Fashion`,
    description: SITE_CONFIG.description,
  },
  icons: {
    icon: "/brand/dekoy-mark.png",
    apple: "/brand/dekoy-mark.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#F8F7F2",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={cn(
        manrope.variable,
        notoBengali.variable,
        "h-full font-sans antialiased"
      )}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: WELCOME_BOOTSTRAP_SCRIPT }}
        />
      </head>
      <body className="flex min-h-svh flex-col bg-ivory text-charcoal">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <WelcomeAnimation />
        {children}
        <Toaster
          position="bottom-right"
          mobileOffset={{ bottom: "5.5rem", left: "1rem", right: "1rem" }}
        />
      </body>
    </html>
  );
}
