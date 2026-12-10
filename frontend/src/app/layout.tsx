import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'OptionLens — Options Strategy Payoff & Greeks Analyzer',
  description:
    'Upload index option chains, compose multi-leg strategies, and inspect exact expiry payoffs, Black-Scholes today curves, and Greeks.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
