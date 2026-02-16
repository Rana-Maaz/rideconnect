// OpenStreetMap Nominatim API
const NOMINATIM_BASE_URL = 'https://nominatim.openstreetmap.org';

// Headers are REQUIRED by OpenStreetMap policy
const HEADERS = {
  'User-Agent': 'RideConnect-App/1.0',
  'Accept-Language': 'en-US,en;q=0.9'
};

export const reverseGeocode = async (lat: number, lng: number) => {
  try {
    const response = await fetch(
      `${NOMINATIM_BASE_URL}/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
      { headers: HEADERS }
    );
    
    if (!response.ok) throw new Error("Geocoding failed");
    
    const data = await response.json();
    
    // Construct a cleaner name
    const addr = data.address || {};
    const name = addr.road || addr.building || addr.amenity || addr.suburb || data.name || "Pinned Location";

    return {
      name: name,
      address: data.display_name,
      lat,
      lng
    };
  } catch (error) {
    console.error("Reverse geocoding error:", error);
    // Return a fallback so the UI doesn't break
    return {
      name: "Location",
      address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      lat,
      lng
    };
  }
};

export const searchPlace = async (query: string) => {
  try {
    const response = await fetch(
      `${NOMINATIM_BASE_URL}/search?format=json&q=${encodeURIComponent(query)}&limit=5&addressdetails=1`,
      { headers: HEADERS }
    );

    if (!response.ok) throw new Error("Search failed");

    const data = await response.json();
    
    return data.map((item: any) => ({
      name: item.name || item.address.road || item.display_name.split(',')[0],
      address: item.display_name,
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon)
    }));
  } catch (error) {
    console.error("Search error:", error);
    return [];
  }
};