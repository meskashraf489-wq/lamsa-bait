import { useEffect, useState } from "react";
import Storefront from "./storefront/Storefront";
import AdminApp from "./admin/AdminApp";
import Account from "./storefront/Account";

function currentView(): "store" | "admin" | "account" {
  if (window.location.hash.startsWith("#/admin")) return "admin";
  if (window.location.hash.startsWith("#/account")) return "account";
  return "store";
}

export default function App() {
  const [view, setView] = useState<"store" | "admin" | "account">(currentView);

  useEffect(() => {
    const onHashChange = () => setView(currentView());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return view === "admin" ? <AdminApp /> : view === "account" ? <Account /> : <Storefront />;
}
