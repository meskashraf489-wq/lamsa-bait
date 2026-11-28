import { useEffect, useState } from "react";
import Storefront from "./storefront/Storefront";
import AdminApp from "./admin/AdminApp";

function currentView(): "store" | "admin" {
  return window.location.hash.startsWith("#/admin") ? "admin" : "store";
}

export default function App() {
  const [view, setView] = useState<"store" | "admin">(currentView);

  useEffect(() => {
    const onHashChange = () => setView(currentView());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return view === "admin" ? <AdminApp /> : <Storefront />;
}
