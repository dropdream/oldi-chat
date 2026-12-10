export type FilterKey = "all" | "restaurant" | "cafe" | "bar" | "culture" | "park" | "events";

export const SANTIAGO: { lat: number; lon: number } = { lat: -33.4372, lon: -70.6506 };

export const FILTERS: { key: FilterKey; label: string; emoji: string }[] = [
  { key: "all", label: "Todos", emoji: "📍" },
  { key: "restaurant", label: "Restaurantes", emoji: "🍽️" },
  { key: "cafe", label: "Cafés", emoji: "☕" },
  { key: "bar", label: "Bares", emoji: "🍻" },
  { key: "culture", label: "Cultura", emoji: "🎭" },
  { key: "park", label: "Parques", emoji: "🌳" },
  { key: "events", label: "Con eventos", emoji: "📅" },
];

const GROUP: Record<string, FilterKey> = {
  restaurant: "restaurant", fast_food: "restaurant", ice_cream: "restaurant",
  cafe: "cafe",
  bar: "bar", pub: "bar", nightclub: "bar",
  cinema: "culture", theatre: "culture", arts_centre: "culture", museum: "culture", gallery: "culture", attraction: "culture",
  park: "park",
};

const LABEL: Record<string, string> = {
  restaurant: "Restaurante", fast_food: "Comida rápida", ice_cream: "Heladería", cafe: "Café",
  bar: "Bar", pub: "Pub", nightclub: "Discoteca", cinema: "Cine", theatre: "Teatro",
  arts_centre: "Centro de arte", museum: "Museo", gallery: "Galería", attraction: "Atracción", park: "Parque",
};

const EMOJI: Record<FilterKey, string> = {
  all: "📍", restaurant: "🍽️", cafe: "☕", bar: "🍻", culture: "🎭", park: "🌳", events: "📅",
};

export const groupOf = (category: string): FilterKey => GROUP[category] ?? "culture";
export const categoryLabel = (category: string) => LABEL[category] ?? category;
export const categoryEmoji = (category: string) => EMOJI[groupOf(category)];

export function formatDistance(m: number) {
  return m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
}

export function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("es-CL", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
}
