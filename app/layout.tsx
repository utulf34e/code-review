import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CODEREVIEW.AI // automated review terminal',
  description:
    'Paste a GitHub repo, PR, or file URL. Get an instant AI code review covering security, performance, and architecture. No login. No tracking.',
  openGraph: {
    title: 'CODEREVIEW.AI',
    description: 'Brutally honest AI code review. Paste URL, get verdict.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="bg-ink text-bone">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
