import type { Metadata } from "next";
import { StoreSettingsView } from "@/components/store-settings-view";

export const metadata: Metadata = { title: "Mi tienda" };

export default function MiTiendaPage() {
  return <StoreSettingsView />;
}
