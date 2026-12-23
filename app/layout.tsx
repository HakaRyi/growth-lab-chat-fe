import type { Metadata } from "next";
import { AppProviders } from "@/src/components/providers/app-providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Project Go", template: "%s | Project Go" },
  description: "Scrum-oriented project management workspace.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" suppressHydrationWarning className="h-full antialiased">
      <head suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('project-go-theme')||'light';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.style.colorScheme=d?'dark':'light'}catch(e){}})()` }} />
      </head>
      <body className="min-h-full" suppressHydrationWarning><AppProviders>{children}</AppProviders></body>
    </html>
  );
}
