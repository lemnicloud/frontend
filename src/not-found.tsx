import ReactDOM from "react-dom/client";
import { ThemeProvider } from "next-themes";
import { NotFoundPage } from "@/pages/NotFound";
import "@/styles/theme.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange><NotFoundPage /></ThemeProvider>,
);
