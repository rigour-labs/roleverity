import type { Metadata } from "next";
import "@fontsource-variable/inter";
import { AuthBoundary } from "@/components/auth-boundary";
import { ThemeProvider, themeInitializationScript } from "@/components/theme-provider";
import { ToastProvider } from "@/components/toast-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Career Agent — From application to interview",
  description: "An outcome-driven workspace for better opportunities, applications, and interviews.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeInitializationScript }} /></head>
      <body><ThemeProvider><AuthBoundary><ToastProvider>{children}</ToastProvider></AuthBoundary></ThemeProvider></body>
    </html>
  );
}
