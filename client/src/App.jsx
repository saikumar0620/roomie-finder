import { BrowserRouter } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import PullToRefresh from "./components/PullToRefresh";
import GuestRegisterPrompt from "./components/GuestRegisterPrompt";
import AppRoutes from "./routes/AppRoutes";
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "./store/useAuthStore";

function App() {
  const checkAuth = useAuthStore((state) => state.checkAuth);
  const queryClient = useQueryClient();
  const lastHiddenAtRef = useRef(0);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        lastHiddenAtRef.current = Date.now();
      } else if (document.visibilityState === "visible") {
        if (lastHiddenAtRef.current && Date.now() - lastHiddenAtRef.current > 30000) {
          queryClient.invalidateQueries();
        }
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [queryClient]);

  return (
    <BrowserRouter>
      <PullToRefresh />
      <GuestRegisterPrompt />
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1">
          <AppRoutes />
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  );
}
export default App;