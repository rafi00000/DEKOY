import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { SITE_CONFIG } from "@/config/site";
import { cn } from "@/lib/utils";

const manrope = Manrope({
  variable: "--app-font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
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
      data-scroll-behavior="smooth"
      className={cn(manrope.variable, "h-full font-sans antialiased")}
    >
      <body className="flex min-h-svh flex-col bg-ivory text-charcoal">
        {children}
        <Toaster
          position="bottom-right"
          mobileOffset={{ bottom: "5.5rem", left: "1rem", right: "1rem" }}
        />
      </body>
    </html>
  );
}
