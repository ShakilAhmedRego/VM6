import "./globals.css";

export const metadata = {
  title: "VerifiedMeasure",
  description: "Lead Distribution Platform"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
