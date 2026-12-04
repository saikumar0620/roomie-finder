import { Toaster } from "react-hot-toast";
// import React from "react";

import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";



const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});
if (localStorage.getItem("theme") === "dark") {
  document.documentElement.classList.add("dark");
}

ReactDOM.createRoot(document.getElementById("root")).render(
  // Wrap your application with ThemeProvider
  <QueryClientProvider client={queryClient}>
    <App />
    <Toaster
      position="top-right"
      reverseOrder={false}
      toastOptions={{
        style: {
          background: "var(--sur)",
          color: "var(--tx)",
          border: "1px solid var(--bdr)",
          borderRadius: "14px",
          boxShadow: "var(--sh2)",
          fontSize: "0.875rem",
          fontWeight: 500,
        },
      }}
    />
  </QueryClientProvider>
);