import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VaniOps — Voice-Powered Enterprise Knowledge & Decision Agent',
  description:
    'Role-governed bilingual voice intelligence for multi-site supply chain & warehouse operations, powered by Google Gemini 3.8 Live.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
