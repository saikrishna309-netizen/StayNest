import { Alert, Linking, PermissionsAndroid, Platform } from 'react-native';

export interface ParsedAddress {
  latitude: number;
  longitude: number;
  addressLine: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  displayName: string;
  source: 'GOOGLE' | 'OSM' | 'MANUAL';
}

export interface GeocodedLocation {
  latitude: number;
  longitude: number;
  addressLine?: string;
  locality?: string;
  cityName?: string;
  stateName?: string;
  pincode?: string;
  displayName?: string;
  mapsUrl: string;
  manualFallbackRequired?: boolean;
}

const GOOGLE_MAPS_API_KEY =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY) || '';

export const parseGoogleComponents = (
  components: any[],
  formattedAddress: string,
  lat: number,
  lng: number
): GeocodedLocation => {
  const get = (type: string) =>
    components.find((c: any) => Array.isArray(c.types) && c.types.includes(type))?.long_name || '';

  const premise = get('premise') || get('subpremise');
  const streetNumber = get('street_number');
  const route = get('route');
  const sublocality = get('sublocality_level_1') || get('sublocality') || get('sublocality_level_2') || get('neighborhood');
  const city = get('locality') || get('administrative_area_level_2');
  const state = get('administrative_area_level_1');
  const pincode = get('postal_code').replace(/\D/g, '').slice(0, 6);

  const streetParts = [premise, streetNumber, route, sublocality].filter(Boolean);
  return {
    latitude: lat,
    longitude: lng,
    addressLine: streetParts.length > 0 ? streetParts.join(', ') : formattedAddress,
    locality: sublocality,
    cityName: city,
    stateName: state,
    pincode: pincode.length === 6 ? pincode : '',
    displayName: formattedAddress,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
  };
};

/**
 * Requests foreground location permission via expo-location (native Android/iOS) or browser geolocation (Web),
 * checks if device GPS services are enabled, and fetches coordinates with high->balanced accuracy fallback.
 */
export const requestBalancedGpsCoordinates = async (): Promise<{ latitude: number; longitude: number } | null> => {
  if (Platform.OS !== 'web') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const ExpoLocation = require('expo-location');
      if (ExpoLocation?.requestForegroundPermissionsAsync) {
        const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(
            'Location Permission Required',
            'Please allow Location access in Settings to fetch your exact PG address automatically.',
            [
              { text: 'Enter Manually', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
          return null;
        }

        if (ExpoLocation.hasServicesEnabledAsync) {
          const servicesEnabled = await ExpoLocation.hasServicesEnabledAsync().catch(() => true);
          if (!servicesEnabled) {
            Alert.alert(
              'Turn On Device Location (GPS)',
              'Phone Location/GPS is currently turned OFF. Turn on Location in your phone Quick Settings or Settings and tap again.',
              [
                { text: 'Enter Manually', style: 'cancel' },
                { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
              ]
            );
            return null;
          }
        }

        // 1. Try fresh accurate fix (Balanced works fast both indoors & outdoors on Android Fused Location)
        try {
          const pos = await Promise.race([
            ExpoLocation.getCurrentPositionAsync({
              accuracy: ExpoLocation.Accuracy?.Balanced ?? 3,
            }),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 9000)),
          ]);
          if (pos?.coords?.latitude && pos?.coords?.longitude) {
            return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          }
        } catch {}

        // 2. Fallback to Low / Network cell+WiFi accuracy if indoor GPS lock timed out
        try {
          const lowPos = await Promise.race([
            ExpoLocation.getCurrentPositionAsync({
              accuracy: ExpoLocation.Accuracy?.Low ?? 2,
            }),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
          ]);
          if (lowPos?.coords?.latitude && lowPos?.coords?.longitude) {
            return { latitude: lowPos.coords.latitude, longitude: lowPos.coords.longitude };
          }
        } catch {}

        // 3. Fallback to most recent system cached fix
        if (ExpoLocation.getLastKnownPositionAsync) {
          try {
            const last = await ExpoLocation.getLastKnownPositionAsync({ maxAge: 300000 });
            if (last?.coords?.latitude && last?.coords?.longitude) {
              return { latitude: last.coords.latitude, longitude: last.coords.longitude };
            }
          } catch {}
        }

        Alert.alert(
          'Unable to Fetch GPS Fix',
          'Could not get a live GPS signal right now. Move near a window or search your street/area in the search bar above.',
          [
            { text: 'OK', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
          ]
        );
        return null;
      }
    } catch {
      // Fall through to browser/Android fallback
    }
  }

  if (Platform.OS === 'android') {
    try {
      const hasFine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
      const hasCoarse = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
      if (!hasFine && !hasCoarse) {
        const grants = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ]).catch(() => ({} as Record<string, string>));
        const granted =
          grants[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED ||
          grants[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
        if (!granted) {
          Alert.alert(
            'Location Permission Denied',
            'Please allow Location access in Settings or enter your address manually.',
            [
              { text: 'Enter Manually', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
          return null;
        }
      }
    } catch {}
  }

  try {
    return await getPositionWithOptions({
      enableHighAccuracy: true,
      timeout: 7000,
      maximumAge: 30000,
    });
  } catch {
    Alert.alert(
      'Unable to Fetch GPS',
      'Could not read your device location. Please turn on GPS or search your street/colony above.',
      Platform.OS !== 'web'
        ? [
            { text: 'Enter Manually', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
          ]
        : [{ text: 'Enter Manually' }]
    );
    return null;
  }
};

const getPositionWithOptions = (
  options: PositionOptions
): Promise<{ latitude: number; longitude: number }> =>
  new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject({ code: 0, message: 'Geolocation unavailable' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      (err) => reject(err),
      options
    );
  });

/**
 * Fast network/IP-based geolocation fallback for mobile devices (iPhone/Android)
 * when native GPS is denied, disabled, or unavailable.
 */
export const fetchIpLocation = async (): Promise<GeocodedLocation | null> => {
  const fetchWithTimeout = async (url: string, ms = 2500) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) return await res.json();
    } catch {
      clearTimeout(t);
    }
    return null;
  };

  try {
    const data = await fetchWithTimeout('https://ipwho.is/', 2500);
    if (data?.success !== false && typeof data?.latitude === 'number' && typeof data?.longitude === 'number') {
      return reverseGeocodeCoords(data.latitude, data.longitude);
    }
  } catch {}

  try {
    const d = await fetchWithTimeout('https://freeipapi.com/api/json', 2200);
    if (typeof d?.latitude === 'number' && typeof d?.longitude === 'number') {
      return reverseGeocodeCoords(d.latitude, d.longitude);
    }
  } catch {}

  return null;
};

/**
 * Reverse-geocodes coordinates using fast parallel BigDataCloud + OpenStreetMap Nominatim
 * so Address Line, Locality, City, State, and 6-digit Pincode fill in under 500ms on iOS/Android.
 */
export const reverseGeocodeCoords = async (
  latitude: number,
  longitude: number
): Promise<GeocodedLocation> => {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  const result: GeocodedLocation = { latitude, longitude, mapsUrl };

  // 0. If Google Maps API key is configured, use Google Geocoding API for exact street address
  if (GOOGLE_MAPS_API_KEY) {
    try {
      const gRes = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${GOOGLE_MAPS_API_KEY}`
      );
      if (gRes.ok) {
        const gData = await gRes.json();
        const first = gData?.results?.[0];
        if (first?.address_components) {
          return parseGoogleComponents(first.address_components, first.formatted_address || '', latitude, longitude);
        }
      }
    } catch {}
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);

  const nomHeaders: Record<string, string> = { 'Accept-Language': 'en' };
  if (Platform.OS !== 'web') {
    nomHeaders['User-Agent'] = 'StayNests-Owner-App/1.0 (contact@staynests.com)';
  }

  // 1. Run Nominatim, Photon, and BigDataCloud concurrently so actual street/colony address is fetched reliably
  const [nomResult, photonResult, bdcResult] = await Promise.allSettled([
    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&addressdetails=1`,
      { headers: nomHeaders, signal: ctrl.signal }
    ).then((r) => (r.ok ? r.json() : null)),
    fetch(
      `https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}&lang=en`,
      { signal: ctrl.signal }
    ).then((r) => (r.ok ? r.json() : null)),
    fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`,
      { signal: ctrl.signal }
    ).then((r) => (r.ok ? r.json() : null)),
  ]);
  clearTimeout(timer);

  // Parse Nominatim details if available (richest Indian street/house/colony/pincode)
  if (nomResult.status === 'fulfilled' && nomResult.value) {
    const nom = nomResult.value;
    const addr = nom?.address || {};
    const rawParts = [
      addr.house_number || addr.building || addr.amenity || addr.shop,
      addr.road || addr.street || addr.pedestrian || addr.footway,
      addr.residential || addr.neighbourhood || addr.quarter || addr.suburb,
    ].filter(Boolean);
    const streetParts = Array.from(new Set(rawParts.map((s: any) => String(s).trim()).filter(Boolean)));

    if (streetParts.length > 0) {
      result.addressLine = streetParts.join(', ');
    } else if (nom.display_name) {
      result.addressLine = String(nom.display_name).split(',').slice(0, 3).map((x: string) => x.trim()).filter(Boolean).join(', ');
    }
    const locStr = addr.suburb || addr.neighbourhood || addr.quarter || addr.residential || addr.city_district || addr.subdistrict;
    if (locStr) {
      result.locality = String(locStr).trim();
    }
    if (addr.city || addr.town || addr.village || addr.state_district || addr.county) {
      result.cityName = String(addr.city || addr.town || addr.village || addr.state_district || addr.county).trim();
    }
    if (addr.state) {
      result.stateName = String(addr.state).trim();
    }
    const rawPin = String(addr.postcode || '').replace(/\D/g, '').slice(0, 6);
    if (rawPin.length === 6) {
      result.pincode = rawPin;
    }
    if (nom.display_name) {
      result.displayName = nom.display_name;
    }
  }

  // Parse Photon Komoot before BigDataCloud so actual street/house info takes priority over city-only fallback
  if (photonResult.status === 'fulfilled' && photonResult.value) {
    const props = photonResult.value?.features?.[0]?.properties || {};
    const streetParts = [
      props.housenumber,
      props.street || props.name,
      props.district || props.suburb || props.locality,
    ].filter(Boolean);
    if (!result.addressLine && streetParts.length > 0) {
      result.addressLine = streetParts.join(', ');
    }
    if (!result.locality && (props.district || props.suburb || props.locality)) {
      result.locality = String(props.district || props.suburb || props.locality).trim();
    }
    if (!result.cityName && (props.city || props.town || props.village || props.county)) {
      result.cityName = String(props.city || props.town || props.village || props.county).trim();
    }
    if (!result.stateName && props.state) {
      result.stateName = String(props.state).trim();
    }
    const rawPin = String(props.postcode || '').replace(/\D/g, '').slice(0, 6);
    if (!result.pincode && rawPin.length === 6) {
      result.pincode = rawPin;
    }
  }

  // Supplement any missing city/locality/pincode with BigDataCloud
  if (bdcResult.status === 'fulfilled' && bdcResult.value) {
    const bdc = bdcResult.value;
    if (!result.locality && bdc?.locality) result.locality = String(bdc.locality).trim();
    if (!result.cityName && (bdc?.city || bdc?.locality)) {
      result.cityName = String(bdc.city || bdc.locality).trim();
    }
    if (!result.stateName && bdc?.principalSubdivision) {
      result.stateName = String(bdc.principalSubdivision).trim();
    }
    const bdcPin = String(bdc?.postcode || '').replace(/\D/g, '').slice(0, 6);
    if (!result.pincode && bdcPin.length === 6) result.pincode = bdcPin;
    const bdcStreet = [bdc?.locality, bdc?.city].filter(Boolean).join(', ');
    if (!result.addressLine && bdcStreet) result.addressLine = bdcStreet;
  }

  if (!result.displayName) {
    result.displayName = [result.addressLine, result.locality, result.cityName, result.stateName, result.pincode]
      .filter(Boolean)
      .join(', ');
  }

  return result;
};

/**
 * Multi-provider place and address search: OpenStreetMap Nominatim + Open-Meteo + Photon.
 * Returns instant, accurate results for any Indian street, locality, colony, landmark, or city.
 */
export const searchAddressPlaces = async (query: string): Promise<GeocodedLocation[]> => {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  if (GOOGLE_MAPS_API_KEY) {
    try {
      const gRes = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(trimmed)}&components=country:IN&key=${GOOGLE_MAPS_API_KEY}`
      );
      if (gRes.ok) {
        const gData = await gRes.json();
        if (Array.isArray(gData?.results) && gData.results.length > 0) {
          return gData.results.slice(0, 6).map((r: any) =>
            parseGoogleComponents(
              r.address_components || [],
              r.formatted_address || '',
              Number(r.geometry?.location?.lat || 0),
              Number(r.geometry?.location?.lng || 0)
            )
          );
        }
      }
    } catch {}
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);

  const results: GeocodedLocation[] = [];
  const seenKeys = new Set<string>();

  try {
    const [nomRes, meteoRes, photonRes] = await Promise.allSettled([
      fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(trimmed)}&addressdetails=1&countrycodes=in&limit=8`,
        {
          headers: {
            'Accept-Language': 'en',
            'User-Agent': 'StayNests-Owner-App/1.0',
          },
          signal: ctrl.signal,
        }
      ).then((r) => (r.ok ? r.json() : [])),
      fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=8&language=en&format=json`,
        { signal: ctrl.signal }
      ).then((r) => (r.ok ? r.json() : { results: [] })),
      fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=6&lang=en`,
        { signal: ctrl.signal }
      ).then((r) => (r.ok ? r.json() : { features: [] })),
    ]);

    clearTimeout(timer);

    // 1. Nominatim results (richest for Indian street addresses & pincodes)
    if (nomRes.status === 'fulfilled' && Array.isArray(nomRes.value)) {
      nomRes.value.forEach((item: any) => {
        const lat = parseFloat(item.lat);
        const lon = parseFloat(item.lon);
        if (isNaN(lat) || isNaN(lon)) return;
        const key = `${lat.toFixed(3)}-${lon.toFixed(3)}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);

        const addr = item.address || {};
        const streetParts = [
          addr.building || addr.house_number,
          addr.road || addr.street,
          addr.suburb || addr.neighbourhood || addr.residential,
        ].filter(Boolean);
        const city = addr.city || addr.town || addr.village || addr.county || '';
        const rawPin = String(addr.postcode || '').replace(/\D/g, '').slice(0, 6);

        results.push({
          latitude: lat,
          longitude: lon,
          addressLine: streetParts.join(', ') || item.display_name?.split(',')?.[0]?.trim() || city,
          locality: String(addr.suburb || addr.neighbourhood || addr.subdistrict || '').trim(),
          cityName: city,
          stateName: addr.state || '',
          pincode: rawPin.length === 6 ? rawPin : undefined,
          displayName: item.display_name || [streetParts.join(', '), city, addr.state, rawPin].filter(Boolean).join(', '),
          mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`,
        });
      });
    }

    // 2. Open-Meteo results (ultra-fast for Indian towns, cities, districts)
    if (meteoRes.status === 'fulfilled' && Array.isArray(meteoRes.value?.results)) {
      meteoRes.value.results.forEach((item: any) => {
        const lat = Number(item.latitude);
        const lon = Number(item.longitude);
        if (isNaN(lat) || isNaN(lon)) return;
        const key = `${lat.toFixed(3)}-${lon.toFixed(3)}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);

        const city = item.name || '';
        const state = item.admin1 || '';
        results.push({
          latitude: lat,
          longitude: lon,
          addressLine: item.admin2 ? `${item.admin2}, ${city}` : city,
          locality: item.admin2 || '',
          cityName: city,
          stateName: state,
          displayName: [city, item.admin2, state, item.country].filter(Boolean).join(', '),
          mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`,
        });
      });
    }

    // 3. Photon results (supplementary landmark coverage)
    if (photonRes.status === 'fulfilled' && Array.isArray(photonRes.value?.features)) {
      photonRes.value.features.forEach((f: any) => {
        const coords = f?.geometry?.coordinates;
        if (!coords || coords.length < 2) return;
        const lon = Number(coords[0]);
        const lat = Number(coords[1]);
        if (isNaN(lat) || isNaN(lon)) return;
        const key = `${lat.toFixed(3)}-${lon.toFixed(3)}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);

        const props = f?.properties || {};
        const streetParts = [
          props.housenumber,
          props.street || props.name,
          props.district || props.suburb || props.locality,
        ].filter(Boolean);
        const city = props.city || props.town || props.village || props.county || '';
        const rawPin = String(props.postcode || '').replace(/\D/g, '').slice(0, 6);

        results.push({
          latitude: lat,
          longitude: lon,
          addressLine: streetParts.join(', ') || props.name || city,
          locality: props.district || props.suburb || props.locality || '',
          cityName: city,
          stateName: props.state || '',
          pincode: rawPin.length === 6 ? rawPin : undefined,
          displayName: [props.name, props.street, city, props.state, rawPin].filter(Boolean).join(', '),
          mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`,
        });
      });
    }
  } catch {
    clearTimeout(timer);
  }

  return results;
};

/**
 * Requests runtime Android foreground location permission, fetches GPS coordinates
 * (high-accuracy first, automatic low-accuracy fallback), and reverse-geocodes
 * Full Address, Locality, City, State & 6-digit Pincode cleanly without intrusive alerts.
 */
export const fetchCurrentPropertyLocation = async (
  silent = true
): Promise<GeocodedLocation | null> => {
  if (Platform.OS === 'android') {
    try {
      const hasFine = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
      const hasCoarse = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION);
      if (!hasFine && !hasCoarse) {
        const grants = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ]).catch(() => ({} as Record<string, string>));
        const granted =
          grants[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED ||
          grants[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
        if (!granted && !silent) {
          Alert.alert(
            'Allow Location Access',
            'Please allow GPS / Location permission to fetch your exact PG address.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
          return null;
        }
      }
    } catch {
      // Proceed gracefully
    }
  }

  let coords: { latitude: number; longitude: number } | null = null;
  if (silent) {
    // Fast non-blocking device GPS check (uses recent/network fix so map opens instantly)
    try {
      coords = await getPositionWithOptions({
        enableHighAccuracy: false,
        timeout: 2000,
        maximumAge: 120000,
      });
    } catch {
      return null;
    }
  } else {
    // Explicit user tap: try high-accuracy GPS first, then fast Wi-Fi/cell fix (never fake IP city)
    try {
      coords = await getPositionWithOptions({
        enableHighAccuracy: true,
        timeout: 6000,
        maximumAge: 15000,
      });
    } catch {
      try {
        coords = await getPositionWithOptions({
          enableHighAccuracy: false,
          timeout: 3000,
          maximumAge: 60000,
        });
      } catch {
        if (Platform.OS !== 'web') {
          Alert.alert(
            'Allow Location / GPS',
            'GPS is turned off or blocked. Please allow Location in Settings, or search your street above.',
            [
              { text: 'OK', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
            ]
          );
        } else {
          Alert.alert(
            'Allow Location Access',
            'Please click "Allow" on your browser location prompt (or enable Location in site settings), then tap Fetch Current Location again.'
          );
        }
        return null;
      }
    }
  }

  if (coords?.latitude && coords?.longitude) {
    return reverseGeocodeCoords(coords.latitude, coords.longitude);
  }

  return null;
};
