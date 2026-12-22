import "./styles/globals.css";
import 'katex/dist/katex.min.css';
import Providers from "./providers/providers";
import { brand, code, google, title } from "./fonts/fonts";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: 'ЕГЭ Викторина - главная',
  description: 'by denver',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: [
      { url: '/apple-icon.png', type: 'image/png', sizes: '180x180' },
    ],
  },
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ru"
      suppressHydrationWarning
      className={
        `h-full antialiased 
        ${google.variable}
        ${title.variable}
        ${code.variable}
        ${brand.variable}
        `
      }
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
