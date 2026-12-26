import "./style.css";
export const metadata = {
  title: "DropSpace | Temporary file sharing",
  referrer: "no-referrer",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
