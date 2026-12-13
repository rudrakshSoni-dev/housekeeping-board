import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Board } from "./Board";
import { GuestPage } from "./GuestPage";
import { ToastProvider } from "./ui";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1 },
    mutations: { retry: false },
  },
});

// Two pages, so the path is enough; no router needed.
const page = window.location.pathname.replace(/\/+$/, "") === "/guest" ? <GuestPage /> : <Board />;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{page}</ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
