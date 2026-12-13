import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AdminPage } from "./AdminPage";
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

// Three pages, so the path is enough; no router needed.
const path = window.location.pathname.replace(/\/+$/, "");
const page = path === "/guest" ? <GuestPage /> : path === "/admin" ? <AdminPage /> : <Board />;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{page}</ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
);
