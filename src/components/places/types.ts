export type Place = {
  id: string;
  name: string;
  category: string;
  lat: number;
  lon: number;
  address: string | null;
  tags: Record<string, string>;
  distance: number;
  upcoming_events: number;
};

export type PlaceEvent = {
  id: string;
  place_id: string;
  conversation_id: string | null;
  title: string;
  description: string | null;
  starts_at: string;
  created_by: string | null;
  places?: { name: string; lat: number; lon: number; category: string } | null;
  profiles?: { display_name: string } | null;
};

export type LatLon = { lat: number; lon: number };

export type Bounds = { south: number; west: number; north: number; east: number };
