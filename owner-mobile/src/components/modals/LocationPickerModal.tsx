import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Image,
  ScrollView,
  SafeAreaView,
  Platform,
  StatusBar as RNStatusBar,
  Linking,
  KeyboardAvoidingView,
  ActivityIndicator,
} from 'react-native';
import {
  GeocodedLocation,
  requestBalancedGpsCoordinates,
  reverseGeocodeCoords,
  searchAddressPlaces,
} from '../../utils/locationHelper';
import { BrandLoader } from '../BrandLoader';

const NativeWebView: any = Platform.OS !== 'web' ? require('react-native-webview').WebView : null;

interface LocationPickerModalProps {
  visible: boolean;
  initialLat?: number | null;
  initialLng?: number | null;
  initialAddress?: string;
  initialCity?: string;
  onClose: () => void;
  onConfirm: (location: GeocodedLocation) => void;
}

const DEFAULT_SOUTH_ASIA_LAT = 17.385; // Hyderabad / South Central India metropolitan hub
const DEFAULT_SOUTH_ASIA_LNG = 78.4867;
const TILE_SIZE = 180;

const buildInteractiveMapHtml = (initLat: number, initLng: number, initZoom: number) => `
<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #e2e8f0; }
    .leaflet-control-attribution { display: none !important; }
    .gps-pulse {
      width: 14px; height: 14px; border-radius: 50%;
      background: #2563eb; border: 2.5px solid #ffffff;
      box-shadow: 0 0 0 6px rgba(37, 99, 235, 0.25);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function() {
      if (typeof L === 'undefined') {
        window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'MAP_ERROR' }));
        return;
      }
      var map = L.map('map', {
        center: [${initLat}, ${initLng}],
        zoom: ${initZoom},
        zoomControl: false,
        attributionControl: false
      });
      // Use Esri World Imagery (Satellite) + Reference overlays (no API key required)
      [
        { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', opacity: 1 },
        { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}', opacity: 0.9 },
        { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', opacity: 0.95 }
      ].forEach(function(layerCfg) {
        L.tileLayer(layerCfg.url, {
          maxZoom: 19,
          maxNativeZoom: 18,
          opacity: layerCfg.opacity
        }).addTo(map);
      });

      var gpsMarker = null;
      var moveTimer = null;
      var skipNextMoveEnd = false;

      map.on('movestart', function() {
        window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'DRAG_START' }));
      });

      map.on('moveend', function() {
        if (skipNextMoveEnd) {
          skipNextMoveEnd = false;
          return;
        }
        clearTimeout(moveTimer);
        moveTimer = setTimeout(function() {
          var c = map.getCenter();
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'CENTER_MOVED',
            lat: Number(c.lat.toFixed(6)),
            lng: Number(c.lng.toFixed(6)),
            zoom: map.getZoom()
          }));
        }, 320);
      });

      window.movePin = function(lat, lng, z, showGpsDot) {
        skipNextMoveEnd = true;
        map.setView([lat, lng], z || map.getZoom(), { animate: true });
        if (showGpsDot) {
          if (gpsMarker) map.removeLayer(gpsMarker);
          gpsMarker = L.marker([lat, lng], {
            icon: L.divIcon({ className: '', html: '<div class="gps-pulse"></div>', iconSize: [14, 14], iconAnchor: [7, 7] })
          }).addTo(map);
        }
      };

      window.zoomMap = function(delta) {
        map.setZoom(Math.max(10, Math.min(19, map.getZoom() + delta)));
      };

      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'MAP_READY' }));
    })();
  </script>
</body>
</html>
`;

const latLonToTileFloat = (lat: number, lon: number, zoom: number) => {
  const n = Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
};

const tileFloatToLatLon = (x: number, y: number, zoom: number) => {
  const n = Math.pow(2, zoom);
  const lon = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lon };
};

export const LocationPickerModal: React.FC<LocationPickerModalProps> = ({
  visible,
  initialLat,
  initialLng,
  initialAddress,
  initialCity,
  onClose,
  onConfirm,
}) => {
  const [lat, setLat] = useState<number>(initialLat || DEFAULT_SOUTH_ASIA_LAT);
  const [lng, setLng] = useState<number>(initialLng || DEFAULT_SOUTH_ASIA_LNG);
  const [hasPin, setHasPin] = useState<boolean>(Boolean(initialLat && initialLng));
  const [zoom, setZoom] = useState<number>(initialLat && initialLng ? 16 : 13);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodedLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [manualFallbackNotice, setManualFallbackNotice] = useState<string | null>(null);
  const [mapPinMoving, setMapPinMoving] = useState(false);
  const [webViewMapError, setWebViewMapError] = useState(false);
  const [addressLine, setAddressLine] = useState(initialAddress || '');
  const [locality, setLocality] = useState('');
  const [cityName, setCityName] = useState(initialCity || '');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');
  const [mapBoxWidth, setMapBoxWidth] = useState(320);
  const searchTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const webViewRef = useRef<any>(null);
  const modalScrollRef = useRef<any>(null);
  const reverseSeqRef = useRef(0);

  const syncMapPin = (targetLat: number, targetLng: number, targetZoom = 17, isLiveGps = false) => {
    if (Platform.OS !== 'web' && webViewRef.current?.injectJavaScript) {
      webViewRef.current.injectJavaScript(
        `window.movePin && window.movePin(${targetLat}, ${targetLng}, ${targetZoom}, ${isLiveGps ? 'true' : 'false'}); true;`
      );
    }
  };

  const applyGeocoded = (loc: GeocodedLocation) => {
    setHasPin(true);
    setLat(Number(loc.latitude.toFixed(6)));
    setLng(Number(loc.longitude.toFixed(6)));
    if (loc.addressLine || loc.cityName || loc.pincode) {
      setManualFallbackNotice(null);
      setAddressLine(loc.addressLine || '');
      setLocality(loc.locality || '');
      setCityName(loc.cityName || '');
      setStateName(loc.stateName || '');
      setPincode(loc.pincode || '');
    } else {
      setManualFallbackNotice('Could not auto-fetch street details. Please enter your address manually below.');
    }
  };

  useEffect(() => {
    if (!visible) {
      setMapReady(false);
      return;
    }
    setSearchResults([]);
    setSearchQuery('');
    setManualFallbackNotice(null);
    if (initialAddress) setAddressLine(initialAddress);
    if (initialCity) setCityName(initialCity);
    if (initialLat && initialLng) {
      setHasPin(true);
      setLat(initialLat);
      setLng(initialLng);
      setZoom(16);
    } else {
      setHasPin(false);
    }

    // Defer heavy map tile rendering by 1 frame so the modal opens with zero lag
    const raf = requestAnimationFrame(() => {
      setMapReady(true);
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, initialLat, initialLng, initialAddress, initialCity]);

  const handleUseCurrentGps = async () => {
    setLocating(true);
    setManualFallbackNotice(null);
    try {
      const coords = await requestBalancedGpsCoordinates();
      if (!coords) {
        setManualFallbackNotice('Location unavailable. Please enter your address manually below.');
        return;
      }
      setHasPin(true);
      setLat(Number(coords.latitude.toFixed(6)));
      setLng(Number(coords.longitude.toFixed(6)));
      setZoom(17);
      syncMapPin(coords.latitude, coords.longitude, 17, true);
      const loc = await reverseGeocodeCoords(coords.latitude, coords.longitude);
      applyGeocoded(loc);
    } catch {
      setManualFallbackNotice('Unable to fetch address details. Please enter your address manually below.');
    } finally {
      setLocating(false);
    }
  };

  const handleWebViewMessage = async (event: any) => {
    try {
      const msg = JSON.parse(event?.nativeEvent?.data || '{}');
      if (msg.type === 'MAP_ERROR') {
        setWebViewMapError(true);
        return;
      }
      if (msg.type === 'DRAG_START') {
        setMapPinMoving(true);
        return;
      }
      if (msg.type === 'CENTER_MOVED' && typeof msg.lat === 'number' && typeof msg.lng === 'number') {
        setMapPinMoving(false);
        const seq = ++reverseSeqRef.current;
        setHasPin(true);
        setLat(Number(msg.lat.toFixed(6)));
        setLng(Number(msg.lng.toFixed(6)));
        if (typeof msg.zoom === 'number') setZoom(msg.zoom);
        setLocating(true);
        try {
          const loc = await reverseGeocodeCoords(msg.lat, msg.lng);
          if (seq === reverseSeqRef.current) {
            applyGeocoded(loc);
          }
        } finally {
          if (seq === reverseSeqRef.current) {
            setLocating(false);
          }
        }
      }
    } catch {}
  };

  const handleSearch = (q: string) => {
    setSearchQuery(q);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (q.trim().length < 3) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await searchAddressPlaces(q);
        setSearchResults(res);
      } finally {
        setSearching(false);
      }
    }, 350);
  };

  const handleMapTap = async (evt: any) => {
    const tapX = evt?.nativeEvent?.locationX;
    const tapY = evt?.nativeEvent?.locationY;
    if (typeof tapX !== 'number' || typeof tapY !== 'number') return;

    const mapHeight = 250;
    const effectiveWidth = mapBoxWidth > 0 ? mapBoxWidth : 360;
    const dxPx = tapX - effectiveWidth / 2;
    const dyPx = tapY - mapHeight / 2;

    const centerTile = latLonToTileFloat(lat, lng, zoom);
    const newTileX = centerTile.x + dxPx / TILE_SIZE;
    const newTileY = centerTile.y + dyPx / TILE_SIZE;
    const { lat: nextLat, lon: nextLng } = tileFloatToLatLon(newTileX, newTileY, zoom);

    // If user was zoomed far out (e.g. India overview), zoom in to neighborhood
    if (zoom < 14) {
      setZoom(15);
    }

    setLat(Number(nextLat.toFixed(6)));
    setLng(Number(nextLng.toFixed(6)));
    setLocating(true);
    try {
      const loc = await reverseGeocodeCoords(nextLat, nextLng);
      applyGeocoded(loc);
    } finally {
      setLocating(false);
    }
  };

  const centerTile = latLonToTileFloat(lat, lng, zoom);
  const centerTileX = Math.floor(centerTile.x);
  const centerTileY = Math.floor(centerTile.y);
  const fracX = (centerTile.x - centerTileX) * TILE_SIZE;
  const fracY = (centerTile.y - centerTileY) * TILE_SIZE;

  const gridOffsets = [-1, 0, 1];
  const mapHeight = 250;
  const gridLeft = mapBoxWidth / 2 - (TILE_SIZE + fracX);
  const gridTop = mapHeight / 2 - (TILE_SIZE + fracY);

  if (!visible) return null;

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity style={styles.backBtn} onPress={onClose} activeOpacity={0.75}>
              <Text style={styles.backBtnText}>←</Text>
            </TouchableOpacity>
            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>Pick Property Location</Text>
              <Text style={styles.headerSub}>Move map pin or tap Use Current Location</Text>
            </View>
            <View style={{ width: 34 }} />
          </View>

          <ScrollView
            ref={modalScrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: 16, paddingBottom: 220 }}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={true}
            showsVerticalScrollIndicator={false}
          >
            {/* Search Input */}
            <View style={styles.searchRow}>
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={handleSearch}
                onSubmitEditing={() => handleSearch(searchQuery)}
                returnKeyType="search"
                placeholder="🔍 Search street, area, colony, landmark, city..."
                placeholderTextColor="#cbd5e1"
              />
              {searching && <BrandLoader variant="inline" style={{ marginLeft: 8 }} />}
            </View>

            {/* Quick Metro City Jump Chips */}
            <View style={{ marginBottom: 10 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: 'row', gap: 6, paddingVertical: 2 }}>
                {[
                  { name: 'Hyderabad', lat: 17.385, lng: 78.4867, state: 'Telangana' },
                  { name: 'Bengaluru', lat: 12.9716, lng: 77.5946, state: 'Karnataka' },
                  { name: 'Vijayawada', lat: 16.5062, lng: 80.648, state: 'Andhra Pradesh' },
                  { name: 'Visakhapatnam', lat: 17.6868, lng: 83.2185, state: 'Andhra Pradesh' },
                  { name: 'Chennai', lat: 13.0827, lng: 80.2707, state: 'Tamil Nadu' },
                  { name: 'Pune', lat: 18.5204, lng: 73.8567, state: 'Maharashtra' },
                  { name: 'Delhi NCR', lat: 28.6139, lng: 77.209, state: 'Delhi' },
                ].map((c) => (
                  <TouchableOpacity
                    key={c.name}
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 5,
                      borderRadius: 8,
                      backgroundColor: cityName.toLowerCase() === c.name.toLowerCase() ? '#fff7ed' : '#f1f5f9',
                      borderWidth: 1,
                      borderColor: cityName.toLowerCase() === c.name.toLowerCase() ? '#fdba74' : '#e2e8f0',
                    }}
                    onPress={() => {
                      setLat(c.lat);
                      setLng(c.lng);
                      setCityName(c.name);
                      setStateName(c.state);
                      setZoom(15);
                      syncMapPin(c.lat, c.lng, 15, false);
                      void reverseGeocodeCoords(c.lat, c.lng).then(applyGeocoded);
                    }}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: cityName.toLowerCase() === c.name.toLowerCase() ? '#c2410c' : '#475569',
                      }}
                    >
                      📍 {c.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            {searchResults.length > 0 && (
              <View style={styles.resultsBox}>
                {searchResults.map((item, idx) => (
                  <TouchableOpacity
                    key={`${item.latitude}-${item.longitude}-${idx}`}
                    style={styles.resultItem}
                    onPress={() => {
                      applyGeocoded(item);
                      setSearchResults([]);
                      setSearchQuery(item.addressLine || '');
                      setZoom(16);
                      syncMapPin(item.latitude, item.longitude, 16, false);
                    }}
                  >
                    <Text style={styles.resultTitle} numberOfLines={1}>
                      📍 {item.addressLine || item.cityName}
                    </Text>
                    <Text style={styles.resultSub} numberOfLines={1}>
                      {item.displayName || `${item.cityName || ''} ${item.pincode || ''}`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Interactive Zomato/Swiggy Style Pan & Pinch-Zoom Map */}
            <View
              style={styles.mapContainer}
              onLayout={(e) => setMapBoxWidth(e.nativeEvent.layout.width)}
            >
              <View style={{ width: '100%', height: mapHeight, overflow: 'hidden', position: 'relative', backgroundColor: '#0f172a' }}>
                {Platform.OS !== 'web' && NativeWebView && !webViewMapError ? (
                  mapReady && (
                    <NativeWebView
                      ref={webViewRef}
                      source={{
                        html: buildInteractiveMapHtml(lat, lng, zoom),
                        baseUrl: 'https://server.arcgisonline.com'
                      }}
                      style={{ flex: 1, backgroundColor: '#0f172a' }}
                      originWhitelist={['*']}
                      javaScriptEnabled
                      domStorageEnabled
                      nestedScrollEnabled
                      onMessage={handleWebViewMessage}
                      onError={() => setWebViewMapError(true)}
                    />
                  )
                ) : (
                  <>
                    {mapReady && (
                      <View
                        pointerEvents="none"
                        style={{
                          position: 'absolute',
                          left: gridLeft,
                          top: gridTop,
                          width: TILE_SIZE * 3,
                          height: TILE_SIZE * 3,
                          flexDirection: 'row',
                          flexWrap: 'wrap',
                        }}
                      >
                        {gridOffsets.map((dy) =>
                          gridOffsets.map((dx) => {
                            const tx = centerTileX + dx;
                            const ty = centerTileY + dy;
                            const tilePath = `${zoom}/${ty}/${tx}`;
                            const satUri = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${tilePath}`;
                            const roadUri = `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/${tilePath}`;
                            const labelUri = `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${tilePath}`;
                            return (
                              <View
                                key={`${zoom}-${tx}-${ty}`}
                                style={{ width: TILE_SIZE, height: TILE_SIZE, position: 'relative' }}
                              >
                                <Image
                                  source={{ uri: satUri }}
                                  style={{ width: TILE_SIZE, height: TILE_SIZE }}
                                />
                                <Image
                                  source={{ uri: roadUri }}
                                  style={{ position: 'absolute', top: 0, left: 0, width: TILE_SIZE, height: TILE_SIZE }}
                                />
                                <Image
                                  source={{ uri: labelUri }}
                                  style={{ position: 'absolute', top: 0, left: 0, width: TILE_SIZE, height: TILE_SIZE }}
                                />
                              </View>
                            );
                          })
                        )}
                      </View>
                    )}
                    <TouchableOpacity
                      activeOpacity={1}
                      onPress={handleMapTap}
                      style={[StyleSheet.absoluteFill, { zIndex: 10 }]}
                    />
                  </>
                )}

                {/* Center Floating Pin Crosshair (exact Zomato/Swiggy pin style) */}
                <View pointerEvents="none" style={[styles.centerPinWrap, mapPinMoving && { marginTop: -38 }]}>
                  <View style={{ alignItems: 'center' }}>
                    <View style={{ backgroundColor: '#0f172a', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, marginBottom: 4 }}>
                      <Text style={{ color: '#ffffff', fontSize: 10, fontWeight: '800' }}>
                        {mapPinMoving ? 'Release to set pin' : locating ? 'Fetching address...' : 'PG Pin'}
                      </Text>
                    </View>
                    <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#ea580c', borderWidth: 3, borderColor: '#ffffff', shadowColor: '#0f172a', shadowOpacity: 0.35, shadowRadius: 6, elevation: 6 }} />
                    <View style={{ width: 3, height: 10, backgroundColor: '#ea580c', marginTop: -2, borderRadius: 2 }} />
                    <View style={{ width: 10, height: 4, borderRadius: 5, backgroundColor: 'rgba(15,23,42,0.28)', marginTop: 1 }} />
                  </View>
                </View>
              </View>

              {/* Map Overlay Controls */}
              <View style={styles.zoomCol}>
                <TouchableOpacity
                  style={styles.zoomBtn}
                  onPress={() => {
                    if (Platform.OS !== 'web' && !webViewMapError && webViewRef.current?.injectJavaScript) {
                      webViewRef.current.injectJavaScript('window.zoomMap && window.zoomMap(1); true;');
                    } else {
                      setZoom((z) => Math.min(18, z + 1));
                    }
                  }}
                >
                  <Text style={styles.zoomBtnText}>+</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.zoomBtn}
                  onPress={() => {
                    if (Platform.OS !== 'web' && !webViewMapError && webViewRef.current?.injectJavaScript) {
                      webViewRef.current.injectJavaScript('window.zoomMap && window.zoomMap(-1); true;');
                    } else {
                      setZoom((z) => Math.max(11, z - 1));
                    }
                  }}
                >
                  <Text style={styles.zoomBtnText}>−</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.gpsFloatingBtn}
                onPress={handleUseCurrentGps}
                disabled={locating}
                activeOpacity={0.85}
              >
                {locating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.gpsFloatingBtnText}>📍 Use Current Location</Text>
                )}
              </TouchableOpacity>
            </View>

          {manualFallbackNotice ? (
            <View style={{ backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 10, padding: 10, marginBottom: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#92400e' }}>
                ✏️ {manualFallbackNotice}
              </Text>
            </View>
          ) : null}

          <View style={styles.coordsBar}>
            <Text style={styles.coordsText}>
              {hasPin ? `Lat: ${lat.toFixed(5)} • Lng: ${lng.toFixed(5)}` : 'Tap Use Current Location or tap map'}
            </Text>
            <TouchableOpacity
              onPress={() =>
                Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`).catch(() => {})
              }
            >
              <Text style={styles.openMapsLink}>Open Google Maps ↗</Text>
            </TouchableOpacity>
          </View>

          {/* Editable Fetched Address Fields */}
          <View style={styles.fieldsCard}>
            <Text style={styles.fieldLabel}>FULL ADDRESS / STREET *</Text>
            <TextInput
              style={styles.input}
              value={addressLine}
              onChangeText={setAddressLine}
              onFocus={() => setTimeout(() => modalScrollRef.current?.scrollToEnd({ animated: true }), 140)}
              placeholder="House/Plot No, Street, Landmark"
              placeholderTextColor="#cbd5e1"
            />

            <Text style={styles.fieldLabel}>LOCALITY / AREA</Text>
            <TextInput
              style={styles.input}
              value={locality}
              onChangeText={setLocality}
              onFocus={() => setTimeout(() => modalScrollRef.current?.scrollToEnd({ animated: true }), 140)}
              placeholder="e.g. Madhapur"
              placeholderTextColor="#cbd5e1"
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>CITY *</Text>
                <TextInput
                  style={styles.input}
                  value={cityName}
                  onChangeText={setCityName}
                  onFocus={() => setTimeout(() => modalScrollRef.current?.scrollToEnd({ animated: true }), 140)}
                  placeholder="e.g. Hyderabad"
                  placeholderTextColor="#cbd5e1"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>PINCODE</Text>
                <TextInput
                  style={styles.input}
                  value={pincode}
                  onChangeText={(v) => setPincode(v.replace(/\D/g, '').slice(0, 6))}
                  onFocus={() => setTimeout(() => modalScrollRef.current?.scrollToEnd({ animated: true }), 140)}
                  keyboardType="numeric"
                  maxLength={6}
                  placeholder="500081"
                  placeholderTextColor="#cbd5e1"
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>STATE</Text>
            <TextInput
              style={[styles.input, { marginBottom: 0 }]}
              value={stateName}
              onChangeText={setStateName}
              onFocus={() => setTimeout(() => modalScrollRef.current?.scrollToEnd({ animated: true }), 140)}
              placeholder="e.g. Telangana"
              placeholderTextColor="#cbd5e1"
            />
          </View>

          <TouchableOpacity
            style={styles.confirmBtn}
            onPress={() => {
              onConfirm({
                latitude: lat,
                longitude: lng,
                addressLine: addressLine.trim(),
                locality: locality.trim(),
                cityName: cityName.trim(),
                stateName: stateName.trim(),
                pincode: pincode.trim() || undefined,
                mapsUrl: `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
              });
              onClose();
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.confirmBtnText}>✓ Confirm & Fill Address Details</Text>
          </TouchableOpacity>
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF7F4',
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 34) + 6 : 0,
    paddingBottom: Platform.OS === 'android' ? 32 : 10,
  },
  header: {
    backgroundColor: '#ffffff',
    paddingTop: Platform.OS === 'android' ? 14 : 10,
    paddingBottom: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#ea580c',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0f172a',
  },
  resultsBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 12,
    overflow: 'hidden',
  },
  resultItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  resultTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  resultSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  mapContainer: {
    height: 250,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    backgroundColor: '#0f172a',
    position: 'relative',
  },
  centerPinWrap: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 110,
    marginLeft: -55,
    marginTop: -62,
    alignItems: 'center',
  },
  zoomCol: {
    position: 'absolute',
    top: 10,
    right: 10,
    gap: 6,
  },
  zoomBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  gpsFloatingBtn: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: '#ea580c',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 99,
    shadowColor: '#ea580c',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  gpsFloatingBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  coordsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  coordsText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  openMapsLink: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#ea580c',
  },
  fieldsCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 4,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 10,
  },
  confirmBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ea580c',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  confirmBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
});
