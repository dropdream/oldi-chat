import type { Metadata } from "next";
import PlacesView from "@/components/places/places-view";

export const metadata: Metadata = { title: "Lugares · Oldi Chat" };

export default function PlacesPage() {
  return <PlacesView />;
}
