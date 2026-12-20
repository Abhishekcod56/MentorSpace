import "./globals.css";

export const metadata = {
  title: "MentorSpace",
  description: "A private one-to-one mentoring room",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
