import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Plus_Jakarta_Sans } from 'next/font/google';
import { AccessibilityProvider } from '@/components/providers/AccessibilityProvider';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
});

const cormorant = Cormorant_Garamond({
  variable: '--font-cormorant',
  subsets: ['latin'],
  weight: ['600', '700'],
});

export const metadata: Metadata = {
  title: 'PerfumArt · Laboratorio de Perfumería',
  description:
    'Gestión profesional de materias primas, formulación de perfumes y acordes, simulador olfativo y calculadora de lotes.',
};

export const viewport: Viewport = {
  themeColor: '#120C1C',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      data-theme="dark"
      data-contrast="normal"
      data-scale="1"
      className={`${jakarta.variable} ${cormorant.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-pa-bg text-pa-text">
        <AccessibilityProvider>{children}</AccessibilityProvider>
      </body>
    </html>
  );
}
