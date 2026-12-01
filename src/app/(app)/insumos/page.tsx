import type { Metadata } from "next";
import { InsumosView } from "@/components/insumos-view";

export const metadata: Metadata = { title: "Insumos" };

export default function InsumosPage() {
  return <InsumosView />;
}
