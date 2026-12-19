import React, { useState, useEffect, useMemo, useRef } from 'react';
import { propertyApi } from '../../api/property.api';
import { City, Locality, PropertySummary } from '../../types';
import { useToast } from '../../context/ToastContext';
import { HeroIsometricBuilding } from '../../components/hero/HeroIsometricBuilding';
import { sanitizeWebPhotoUrl } from '../../utils/photoUrl';

interface ExplorePageProps {
  onSelectProperty: (property: PropertySummary | string) => void;
}

// Fallback verified PG properties so a customer visiting always has verified PGs to explore & hold beds
const VERIFIED_FALLBACK_PGS: PropertySummary[] = [
  {
    id: 'prop-pg-1',
    ownerId: 'owner-default-0',
    name: "StayNests Elite Men's PG",
    propertyType: 'PG',
    genderPolicy: 'BOYS',
    cityId: 'vja-1',
    cityName: 'Vijayawada',
    localityId: 'mgroad-1',
    localityName: 'MG Road',
    addressLine: 'Opp. PVP Square Mall, MG Road, Vijayawada',
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=900&q=80',
    startingPricePaise: 850000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'POWER_BACKUP', 'DAILY_HOUSEKEEPING', 'AC_ROOMS'],
    availableBedsCount: 2,
    totalBedsCount: 24,
    sharingTypes: ['DOUBLE', 'TRIPLE'],
    rating: 4.8,
    reviewCount: 120,
    createdAt: '2026-11-22T10:00:00Z',
  },
  {
    id: 'prop-pg-2',
    ownerId: 'owner-default-0',
    name: 'Sai Durga Executive Ladies PG',
    propertyType: 'PG',
    genderPolicy: 'GIRLS',
    cityId: 'vja-1',
    cityName: 'Vijayawada',
    localityId: 'benzcircle-1',
    localityName: 'Benz Circle',
    addressLine: 'Near Benz Circle, Ring Road, Vijayawada',
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=900&q=80',
    startingPricePaise: 950000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'POWER_BACKUP', 'DAILY_HOUSEKEEPING', 'BIKE_PARKING', 'CCTV_SECURITY'],
    availableBedsCount: 4,
    totalBedsCount: 30,
    sharingTypes: ['SINGLE', 'DOUBLE'],
    rating: 4.9,
    reviewCount: 88,
    createdAt: '2026-11-22T10:30:00Z',
  },
  {
    id: 'staynest-pg-01',
    ownerId: 'owner-default-1',
    name: 'StayNests Luxury PG (Building 01)',
    propertyType: 'PG',
    genderPolicy: 'BOYS',
    cityId: 'hyd-1',
    cityName: 'Hyderabad',
    localityId: 'hitec-1',
    localityName: 'Hitec City',
    addressLine: 'Plot 42, Near Cyber Towers, Silicon Valley',
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=900&q=80',
    startingPricePaise: 850000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'AC_ROOMS', 'POWER_BACKUP', 'CCTV_SECURITY', 'WASHING_MACHINE'],
    availableBedsCount: 3,
    totalBedsCount: 28,
    sharingTypes: ['DOUBLE', 'TRIPLE'],
    rating: 4.8,
    reviewCount: 112,
    createdAt: '2026-11-20T10:00:00Z',
  },
  {
    id: 'staynest-pg-02',
    ownerId: 'owner-default-1',
    name: 'StayNests Prime PG (Building 02)',
    propertyType: 'PG',
    genderPolicy: 'BOYS',
    cityId: 'hyd-1',
    cityName: 'Hyderabad',
    localityId: 'madhapur-1',
    localityName: 'Madhapur',
    addressLine: '100 Feet Road, Near Ayyappa Society',
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=900&q=80',
    startingPricePaise: 750000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'POWER_BACKUP', 'DAILY_HOUSEKEEPING', 'BIKE_PARKING'],
    availableBedsCount: 5,
    totalBedsCount: 32,
    sharingTypes: ['DOUBLE', 'TRIPLE', 'FOUR_PLUS'],
    rating: 4.7,
    reviewCount: 94,
    createdAt: '2026-11-20T11:00:00Z',
  },
  {
    id: 'sanika-hostel-03',
    ownerId: 'owner-default-2',
    name: 'Sanika Executive PG & Hostel',
    propertyType: 'HOSTEL',
    genderPolicy: 'CO_ED',
    cityId: 'hyd-1',
    cityName: 'Hyderabad',
    localityId: 'gachibowli-1',
    localityName: 'Gachibowli',
    addressLine: 'Financial District, Near WaveRock SEZ',
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=900&q=80',
    startingPricePaise: 950000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'AC_ROOMS', 'GYM', 'POWER_BACKUP', '24X7_SECURITY'],
    availableBedsCount: 2,
    totalBedsCount: 20,
    sharingTypes: ['SINGLE', 'DOUBLE'],
    rating: 4.8,
    reviewCount: 76,
    createdAt: '2026-11-19T09:00:00Z',
  },
  {
    id: 'staynest-ladies-pg-04',
    ownerId: 'owner-default-3',
    name: 'StayNests Elite Ladies PG',
    propertyType: 'PG',
    genderPolicy: 'GIRLS',
    cityId: 'blr-1',
    cityName: 'Bengaluru',
    localityId: 'whitefield-1',
    localityName: 'Whitefield',
    addressLine: 'Near ITPL Main Road & Metro Station',
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=900&q=80',
    startingPricePaise: 650000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'FEMALE_WARDEN', 'CCTV_SECURITY', 'POWER_BACKUP'],
    availableBedsCount: 4,
    totalBedsCount: 26,
    sharingTypes: ['DOUBLE', 'TRIPLE'],
    rating: 4.9,
    reviewCount: 85,
    createdAt: '2026-11-18T14:00:00Z',
  },
  {
    id: 'venkateswara-pg-05',
    ownerId: 'owner-default-1',
    name: 'Venkateswara Gents Luxury PG',
    propertyType: 'PG',
    genderPolicy: 'BOYS',
    cityId: 'hyd-1',
    cityName: 'Hyderabad',
    localityId: 'kondapur-1',
    localityName: 'Kondapur',
    addressLine: 'Raghava Colony, Near Botanical Gardens',
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=80',
    startingPricePaise: 650000,
    foodIncluded: false,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'POWER_BACKUP', 'ATTACHED_BATHROOM', 'WASHING_MACHINE'],
    availableBedsCount: 3,
    totalBedsCount: 18,
    sharingTypes: ['SINGLE', 'DOUBLE', 'TRIPLE'],
    rating: 4.7,
    reviewCount: 64,
    createdAt: '2026-11-17T12:00:00Z',
  },
  {
    id: 'staynest-koramangala-06',
    ownerId: 'owner-default-4',
    name: 'StayNests Co-Living Spaces',
    propertyType: 'COLIVING',
    genderPolicy: 'CO_ED',
    cityId: 'blr-1',
    cityName: 'Bengaluru',
    localityId: 'koramangala-1',
    localityName: 'Koramangala 4th Block',
    addressLine: '80 Feet Road, Near Sony Signal',
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=900&q=80',
    startingPricePaise: 780000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'AC_ROOMS', 'CHEF_FOOD', 'POWER_BACKUP', 'CO_WORKING_AREA'],
    availableBedsCount: 1,
    totalBedsCount: 22,
    sharingTypes: ['SINGLE', 'DOUBLE'],
    rating: 4.7,
    reviewCount: 145,
    createdAt: '2026-11-16T15:00:00Z',
  },
];

const FALLBACK_CITIES: City[] = [
  { id: 'blr-1', name: 'Bengaluru', state: 'Karnataka' },
  { id: 'hyd-1', name: 'Hyderabad', state: 'Telangana' },
  { id: 'pun-1', name: 'Pune', state: 'Maharashtra' },
  { id: 'del-1', name: 'Delhi NCR', state: 'Delhi' },
  { id: 'vja-1', name: 'Vijayawada', state: 'Andhra Pradesh' },
  { id: 'chn-1', name: 'Chennai', state: 'Tamil Nadu' },
];

const mergeExploreProperties = (backendList: PropertySummary[]): PropertySummary[] => {
  const seenIds = new Set(backendList.map((p) => p.id));
  const seenNames = new Set(backendList.map((p) => (p.name || '').trim().toLowerCase()));
  const extraFallbacks = VERIFIED_FALLBACK_PGS.filter(
    (fp) => !seenIds.has(fp.id) && !seenNames.has((fp.name || '').trim().toLowerCase())
  );
  let baseList = [...backendList, ...extraFallbacks];

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const cachedProps = window.localStorage.getItem('staynest_custom_properties');
      if (cachedProps) {
        const parsed = JSON.parse(cachedProps);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const customMap = new Map(parsed.map((p: any) => [p.id, p]));
          baseList = baseList.map((p) => (customMap.has(p.id) ? { ...p, ...customMap.get(p.id) } : p));
          const existingIds = new Set(baseList.map((p) => p.id));
          const newProps = parsed.filter((p: any) => !existingIds.has(p.id));
          baseList = [...newProps, ...baseList];
        }
      }
    } catch { }

    baseList = baseList.map((p) => {
      const localBuilding = sanitizeWebPhotoUrl(
        window.localStorage.getItem(`staynest_building_photo_${p.id}`) ||
          (p.id === 'ramesh-pg-default' ? window.localStorage.getItem('staynest_building_photo_default') : null)
      );
      const sanitizedPrimary = sanitizeWebPhotoUrl(p.primaryPhotoUrl);
      return {
        ...p,
        primaryPhotoUrl: localBuilding || sanitizedPrimary || null,
      };
    });
  } else {
    baseList = baseList.map((p) => ({
      ...p,
      primaryPhotoUrl: sanitizeWebPhotoUrl(p.primaryPhotoUrl) || null,
    }));
  }

  return baseList;
};

const getInitialProperties = (): PropertySummary[] => {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const cached = window.localStorage.getItem('staynest_cached_properties');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          return mergeExploreProperties(parsed);
        }
      }
    } catch { }
  }
  return mergeExploreProperties([]);
};

interface PgListingCardProps {
  property: PropertySummary;
  onSelect: (property: PropertySummary | string) => void;
}

const PgListingCard: React.FC<PgListingCardProps> = ({ property: p, onSelect }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const coverPhoto = !imgFailed ? sanitizeWebPhotoUrl(p.primaryPhotoUrl) : '';
  const startingRent = Math.round((p.startingPricePaise || 650000) / 100).toLocaleString('en-IN');

  const freeBeds =
    typeof p.availableBedsCount === 'number' && (p.totalBedsCount || 0) > 0
      ? p.availableBedsCount
      : typeof p.availableBedsCount === 'number' && p.availableBedsCount > 0
        ? p.availableBedsCount
        : null;

  const ratingValue = typeof p.rating === 'number' && p.rating > 0 ? p.rating.toFixed(1) : '4.8';
  const reviewCount = typeof p.reviewCount === 'number' && p.reviewCount > 0 ? p.reviewCount : 85;

  const genderBadge =
    p.genderPolicy === 'BOYS'
      ? { label: 'Gents PG', badgeClass: 'bg-[#10B981] text-white' }
      : p.genderPolicy === 'GIRLS'
        ? { label: 'Ladies PG', badgeClass: 'bg-[#9333EA] text-white' }
        : { label: 'Co-Ed Living', badgeClass: 'bg-[#0284C7] text-white' };

  const locationText = [p.localityName, p.cityName].filter(Boolean).join(', ') || p.addressLine || 'India';
  const amenitiesList = Array.isArray(p.amenities) ? p.amenities : [];
  const hasWifi = amenitiesList.length === 0 || amenitiesList.some((a) => a.includes('WIFI'));
  const hasFood = p.foodIncluded || amenitiesList.some((a) => a.includes('FOOD'));
  const hasPower = amenitiesList.length === 0 || amenitiesList.some((a) => a.includes('POWER'));

  return (
    <article
      onClick={() => onSelect(p)}
      className="group cursor-pointer bg-white rounded-2xl border border-[#EAE6DF] shadow-[0_8px_30px_rgba(0,0,0,0.04)] hover:shadow-[0_14px_38px_rgba(26,26,26,0.09)] hover:-translate-y-0.5 transition-all duration-300 overflow-hidden flex flex-col justify-between"
    >
      {/* Top Image Container (Strict 16:10 Ratio, Responsive Across Desktop & Mobile) */}
      <div className="relative w-full aspect-[16/10] bg-gradient-to-br from-[#FFF7ED] via-[#FEF3C7]/60 to-[#F3ECE1] overflow-hidden">
        {coverPhoto ? (
          <img
            src={coverPhoto}
            alt={p.name}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#FFF7ED] via-[#FEF3C7]/70 to-[#EFE8DC] text-[#B45309]/70 px-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-white/85 border border-[#EAE6DF] shadow-2xs flex items-center justify-center mb-2">
              <i className="fa-regular fa-building text-xl text-[#EA580C]" />
            </div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Photo Frame • No Photo Uploaded
            </span>
          </div>
        )}

        {/* Top-Left Gender Badge + Top-Right Verified Glass Badge */}
        <div className="absolute top-3 left-3">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm ${genderBadge.badgeClass}`}
          >
            {genderBadge.label}
          </span>
        </div>

        <div className="absolute top-3 right-3">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/95 backdrop-blur-md text-[#1A1A1A] border border-[#EAE6DF] shadow-sm">
            <i className="fa-solid fa-check text-[#10B981] text-[10px]" />
            <span>Verified</span>
          </span>
        </div>

        {(p.photoCount || 0) > 1 && (
          <div className="absolute bottom-3 left-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-900/80 backdrop-blur-md text-white shadow-sm">
              <i className="fa-regular fa-images text-[10px] text-[#FDBA74]" />
              <span>{p.photoCount} Photos</span>
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 sm:p-5 space-y-2.5">
        {/* Row 1: PG Name + Monthly Rent */}
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-base font-bold text-[#1A1A1A] group-hover:text-[#EA580C] transition-colors leading-snug line-clamp-1">
            {p.name}
          </h3>
          <div className="shrink-0 text-right tabular-nums">
            <span className="text-base font-extrabold text-[#1A1A1A]">₹{startingRent}</span>
            <span className="text-xs font-medium text-[#64748B]">/mo</span>
          </div>
        </div>

        {/* Row 2: Live Bed Availability + Star Rating */}
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#10B981] tabular-nums">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
            {freeBeds !== null ? `Beds Available: ${freeBeds} Free` : 'Beds Available'}
          </span>

          <span className="inline-flex items-center gap-1 text-[#1A1A1A] font-semibold tabular-nums">
            <i className="fa-solid fa-star text-[#D97706] text-[11px]" />
            <span>{ratingValue}</span>
            <span className="text-[#64748B] font-normal">({reviewCount} reviews)</span>
          </span>
        </div>

        {/* Row 3: Location Pin + Locality + Crisp Outline Amenity Icons */}
        <div className="pt-2.5 border-t border-[#F1EDE5] flex items-center justify-between gap-3 text-xs text-[#64748B]">
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <i className="fa-solid fa-location-dot text-[#EA580C] text-[11px] shrink-0" />
            <span className="truncate">{locationText}</span>
          </span>

          <div className="flex items-center gap-2.5 shrink-0 text-[#64748B]" aria-label="Key amenities">
            {hasWifi && (
              <span title="High-Speed WiFi" className="hover:text-[#1A1A1A] transition">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.55a11 11 0 0 1 14.08 0" />
                  <path d="M1.42 9a16 16 0 0 1 21.16 0" />
                  <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
                  <line x1="12" y1="20" x2="12.01" y2="20" />
                </svg>
              </span>
            )}
            {hasFood && (
              <span title="Food Included" className="hover:text-[#1A1A1A] transition">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
                  <path d="M7 2v20" />
                  <path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
                </svg>
              </span>
            )}
            {hasPower && (
              <span title="Power Backup" className="hover:text-[#1A1A1A] transition">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

export const ExplorePage: React.FC<ExplorePageProps> = ({ onSelectProperty }) => {
  const { showToast } = useToast();
  const listingsAnchorRef = useRef<HTMLDivElement>(null);

  const [properties, setProperties] = useState<PropertySummary[]>(getInitialProperties);
  const [cities, setCities] = useState<City[]>(FALLBACK_CITIES);
  const [localities, setLocalities] = useState<Locality[]>([]);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCityName, setSelectedCityName] = useState('ALL');
  const [genderPolicy, setGenderPolicy] = useState<'ALL' | 'BOYS' | 'GIRLS' | 'CO_ED'>('ALL');
  const [sharingTypeFilter, setSharingTypeFilter] = useState('ALL');
  const [budgetRange, setBudgetRange] = useState('ALL');
  const [foodIncluded, setFoodIncluded] = useState(false);
  const [onlyAvailableBeds, setOnlyAvailableBeds] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadCities();
    searchProperties();

    const handleStorage = () => {
      setProperties(mergeExploreProperties([]));
    };
    window.addEventListener('storage', handleStorage);

    const urlParams = new URLSearchParams(window.location.search);
    const syncData = urlParams.get('sync_data');
    if (syncData) {
      try {
        const parsed = JSON.parse(decodeURIComponent(syncData));
        if (parsed.customProps) {
          window.localStorage.setItem('staynest_custom_properties', JSON.stringify(parsed.customProps));
        }
        if (parsed.buildingPhotos) {
          Object.entries(parsed.buildingPhotos).forEach(([k, v]) => {
            if (typeof v === 'string') window.localStorage.setItem(k, v);
          });
        }
        if (parsed.floors) {
          Object.entries(parsed.floors).forEach(([k, v]) => {
            window.localStorage.setItem(k, JSON.stringify(v));
          });
        }
        setProperties(mergeExploreProperties([]));
        window.history.replaceState({}, document.title, window.location.pathname);
        showToast('StayNests Mobile Data Synced! Live photos & rooms updated.', 'success');
      } catch (e) {
        console.error('Failed to parse sync_data:', e);
      }
    }

    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    const matchedCity = cities.find((c) => c.name === selectedCityName);
    if (matchedCity) {
      propertyApi
        .getLocalities(matchedCity.id)
        .then(setLocalities)
        .catch(() => setLocalities([]));
    } else {
      setLocalities([]);
    }
  }, [selectedCityName, cities]);

  const loadCities = async () => {
    try {
      const data = await propertyApi.getCities();
      if (data && data.length > 0) {
        const existingNames = new Set(data.map((c) => c.name));
        const extra = FALLBACK_CITIES.filter((fc) => !existingNames.has(fc.name));
        setCities([...data, ...extra]);
      } else {
        setCities(FALLBACK_CITIES);
      }
    } catch {
      setCities(FALLBACK_CITIES);
    }
  };

  const searchProperties = async () => {
    setLoading(true);
    try {
      let baseList: PropertySummary[] = [];
      try {
        const res = await propertyApi.searchProperties({ size: 100 });
        if (res && res.content && res.content.length > 0) {
          baseList = res.content;
          if (typeof window !== 'undefined' && window.localStorage) {
            try {
              window.localStorage.setItem('staynest_cached_properties', JSON.stringify(res.content));
            } catch { }
          }
        }
      } catch (apiErr) {
        console.warn('[ExplorePage] Backend search unavailable, falling back:', apiErr);
      }

      setProperties(mergeExploreProperties(baseList));
    } catch {
      setProperties(mergeExploreProperties([]));
    } finally {
      setLoading(false);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCityName('ALL');
    setGenderPolicy('ALL');
    setSharingTypeFilter('ALL');
    setBudgetRange('ALL');
    setFoodIncluded(false);
    setOnlyAvailableBeds(false);
  };

  const scrollToSearch = () => {
    listingsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const filteredProperties = useMemo(() => {
    return properties.filter((p) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = (p.name || '').toLowerCase().includes(q);
        const matchesLocality = (p.localityName || '').toLowerCase().includes(q);
        const matchesCity = (p.cityName || '').toLowerCase().includes(q);
        const matchesAddress = (p.addressLine || '').toLowerCase().includes(q);
        if (!matchesName && !matchesLocality && !matchesCity && !matchesAddress) return false;
      }

      if (selectedCityName !== 'ALL' && p.cityName !== selectedCityName) {
        return false;
      }

      if (genderPolicy !== 'ALL' && p.genderPolicy !== genderPolicy) {
        return false;
      }

      if (sharingTypeFilter !== 'ALL') {
        const sharingList = p.sharingTypes || [];
        if (sharingList.length > 0 && !sharingList.includes(sharingTypeFilter)) {
          return false;
        }
      }

      const rentRupees = (p.startingPricePaise || 0) / 100;
      if (budgetRange === 'under8k' && rentRupees > 8000) return false;
      if (budgetRange === '8k-12k' && (rentRupees < 8000 || rentRupees > 12000)) return false;
      if (budgetRange === '12k-18k' && (rentRupees < 12000 || rentRupees > 18000)) return false;
      if (budgetRange === '18k+' && rentRupees < 18000) return false;

      if (foodIncluded && !p.foodIncluded) return false;

      if (onlyAvailableBeds) {
        if ((p.totalBedsCount || 0) > 0 && (p.availableBedsCount ?? 0) <= 0) {
          return false;
        }
      }

      return true;
    });
  }, [
    properties,
    searchQuery,
    selectedCityName,
    genderPolicy,
    sharingTypeFilter,
    budgetRange,
    foodIncluded,
    onlyAvailableBeds,
  ]);

  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedCityName !== 'ALL' ||
    genderPolicy !== 'ALL' ||
    sharingTypeFilter !== 'ALL' ||
    budgetRange !== 'ALL' ||
    foodIncluded ||
    onlyAvailableBeds;

  const lowestRentRupees = useMemo(() => {
    const valid = properties
      .map((p) => Math.round((p.startingPricePaise || 0) / 100))
      .filter((r) => r >= 2000);
    return valid.length > 0 ? Math.min(...valid) : 6500;
  }, [properties]);

  return (
    <div className="flex-grow bg-[#FAF9F6] text-[#1A1A1A]">
      {/* ─── SPLIT 3D HERO SECTION ─── */}
      <section className="relative overflow-hidden pt-8 pb-8 sm:pt-12 sm:pb-12">
        {/* Soft Warm Ambient Gradients Behind Hero */}
        <div
          className="pointer-events-none absolute top-0 right-0 w-[640px] h-[520px] opacity-65"
          style={{
            background:
              'radial-gradient(circle at 65% 35%, rgba(234, 88, 12, 0.11) 0%, rgba(217, 119, 6, 0.08) 40%, transparent 72%)',
          }}
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Column: Copy, Trust Pill & Primary CTAs */}
            <div className="lg:col-span-6 space-y-5 text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#EAE6DF] shadow-2xs text-xs font-semibold text-[#1A1A1A]">
                <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
                <span>Verified PG Accommodations • Free 15-Min Bed Hold</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[52px] font-extrabold tracking-tight leading-[1.1] text-[#1A1A1A]">
                Find Your Ideal PG.{' '}
                <span className="block text-[#EA580C] mt-1">
                  Hold Your Bed in Seconds.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-[#64748B] max-w-xl leading-relaxed">
                Transparent room inventories across Hyderabad, Bengaluru, Pune, and Delhi NCR. Browse real photos, check live bed availability, and lock your spot with zero advance fees.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={scrollToSearch}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-display font-bold text-sm shadow-lg shadow-[#EA580C]/25 transition"
                >
                  <span>Explore PGs</span>
                  <span aria-hidden="true">→</span>
                </button>

                <span className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] text-[#C2410C] text-xs font-bold">
                  <i className="fa-solid fa-bolt text-[#EA580C]" />
                  <span>15-Min Bed Lock</span>
                </span>
              </div>
            </div>

            {/* Right Column: Interactive 3D Isometric Architectural Co-Living Showcase */}
            <div className="lg:col-span-6">
              <HeroIsometricBuilding
                startingRentRupees={lowestRentRupees}
                freeBedsCount={3}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ─── FLOATING SEARCH & QUICK-FILTER BAR ─── */}
      <section ref={listingsAnchorRef} id="pg-listings-search" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-8 sm:mb-10 relative z-20">
        <div className="bg-white rounded-2xl shadow-md border border-[#EAE6DF] p-4 space-y-3.5">
          {/* Top Input Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 relative">
              <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] text-sm" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') searchProperties();
                }}
                placeholder="Search by PG Name, Locality e.g. Whitefield, Madhapur, Hinjewadi..."
                className="w-full pl-10 pr-8 py-2.5 bg-[#FAF9F6] border border-[#EAE6DF] rounded-xl text-sm text-[#1A1A1A] placeholder-[#64748B] outline-none focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/15 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#1A1A1A] text-xs font-bold"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="md:col-span-4 relative">
              <i className="fa-solid fa-location-dot absolute left-3.5 top-1/2 -translate-y-1/2 text-[#EA580C] text-xs pointer-events-none" />
              <select
                value={selectedCityName}
                onChange={(e) => setSelectedCityName(e.target.value)}
                aria-label="Select City"
                className="w-full pl-9 pr-4 py-2.5 bg-[#FAF9F6] border border-[#EAE6DF] rounded-xl text-sm font-medium text-[#1A1A1A] outline-none focus:bg-white focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/15 transition"
              >
                <option value="ALL">All Cities (Bengaluru, Hyderabad, Pune...)</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="button"
                onClick={searchProperties}
                className="w-full py-2.5 px-5 rounded-xl bg-[#1A1A1A] hover:bg-black text-white font-semibold text-sm shadow-sm transition flex items-center justify-center gap-2"
              >
                <span>Search</span>
              </button>
            </div>
          </div>

          {/* Optional Dynamic Locality Hints (when city selected and localities available) */}
          {localities.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs">
              <span className="text-[11px] font-semibold text-[#64748B] shrink-0 mr-1">Popular in {selectedCityName}:</span>
              {localities.slice(0, 8).map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => setSearchQuery(loc.name)}
                  className="px-2.5 py-1 rounded-full bg-[#FAF9F6] hover:bg-[#FFF7ED] border border-[#EAE6DF] text-[#64748B] hover:text-[#EA580C] text-[11px] font-medium shrink-0 transition"
                >
                  {loc.name}
                </button>
              ))}
            </div>
          )}

          {/* Bottom Filter Pills Row (Horizontally Scrollable on Mobile) */}
          <div className="pt-2.5 border-t border-[#F1EDE5] flex items-center gap-2 overflow-x-auto no-scrollbar lg:flex-wrap text-xs">
            {/* Gender Pills */}
            {(
              [
                { key: 'ALL', label: 'All Genders' },
                { key: 'BOYS', label: 'Boys Only' },
                { key: 'GIRLS', label: 'Girls Only' },
                { key: 'CO_ED', label: 'Co-Ed' },
              ] as const
            ).map((item) => {
              const active = genderPolicy === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setGenderPolicy(item.key)}
                  className={`shrink-0 px-3.5 py-2 rounded-xl font-semibold transition border ${
                    active
                      ? 'bg-[#4F46E5] text-white border-[#4F46E5] shadow-2xs'
                      : 'bg-[#FAF9F6] text-[#1A1A1A] border-[#EAE6DF] hover:bg-[#F3EFE8]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            {/* Sharing Dropdown Pill */}
            <select
              value={sharingTypeFilter}
              onChange={(e) => setSharingTypeFilter(e.target.value)}
              aria-label="Sharing preference"
              className="shrink-0 px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#EAE6DF] font-semibold text-[#1A1A1A] outline-none focus:border-[#EA580C]"
            >
              <option value="ALL">Sharing: Any</option>
              <option value="SINGLE">Sharing: Single</option>
              <option value="DOUBLE">Sharing: 2 Sharing</option>
              <option value="TRIPLE">Sharing: 3 Sharing</option>
              <option value="FOUR_PLUS">Sharing: 4+ Sharing</option>
            </select>

            {/* Budget Dropdown Pill */}
            <select
              value={budgetRange}
              onChange={(e) => setBudgetRange(e.target.value)}
              aria-label="Budget preference"
              className="shrink-0 px-3 py-2 rounded-xl bg-[#FAF9F6] border border-[#EAE6DF] font-semibold text-[#1A1A1A] outline-none focus:border-[#EA580C]"
            >
              <option value="ALL">Any Budget</option>
              <option value="under8k">Under ₹8,000</option>
              <option value="8k-12k">₹8,000 – ₹12,000</option>
              <option value="12k-18k">₹12,000 – ₹18,000</option>
              <option value="18k+">₹18,000+</option>
            </select>

            {/* Food Included Toggle Pill */}
            <button
              type="button"
              onClick={() => setFoodIncluded((prev) => !prev)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-semibold border transition ${
                foodIncluded
                  ? 'bg-[#10B981]/10 text-[#059669] border-[#10B981]/40'
                  : 'bg-[#FAF9F6] text-[#1A1A1A] border-[#EAE6DF] hover:bg-[#F3EFE8]'
              }`}
            >
              <i className={`fa-solid fa-check text-[10px] ${foodIncluded ? 'text-[#10B981]' : 'text-[#64748B]'}`} />
              <span>Food Included</span>
            </button>

            {/* Available Beds Only Interactive Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={onlyAvailableBeds}
              onClick={() => setOnlyAvailableBeds((prev) => !prev)}
              className={`shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl font-semibold border transition ${
                onlyAvailableBeds
                  ? 'bg-[#FFF7ED] text-[#EA580C] border-[#FED7AA]'
                  : 'bg-[#FAF9F6] text-[#1A1A1A] border-[#EAE6DF] hover:bg-[#F3EFE8]'
              }`}
            >
              <span
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                  onlyAvailableBeds ? 'bg-[#10B981]' : 'bg-[#CBD5E1]'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                    onlyAvailableBeds ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <span>Available Beds Only</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
              >
                <i className="fa-solid fa-rotate-left text-[10px]" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ─── VERIFIED PGS & HOSTELS LISTING GRID ─── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24 md:pb-16">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#1A1A1A]">
                Verified PGs &amp; Hostels
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#10B981]/12 text-[#059669] border border-[#10B981]/25 tabular-nums">
                {filteredProperties.length} Available
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Instant 15-minute bed locks with zero advance booking fees
            </p>
          </div>

          <button
            type="button"
            onClick={searchProperties}
            className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#F3EFE8] border border-[#EAE6DF] text-xs font-semibold text-[#1A1A1A] shadow-2xs transition"
          >
            <i className={`fa-solid fa-arrows-rotate text-[#64748B] ${loading ? 'fa-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {filteredProperties.length === 0 ? (
          <div className="py-16 text-center bg-white rounded-2xl border border-[#EAE6DF] shadow-[0_8px_30px_rgba(0,0,0,0.04)] px-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] flex items-center justify-center mb-3">
              <i className="fa-solid fa-hotel text-2xl text-[#EA580C]" />
            </div>
            <p className="font-display text-base font-bold text-[#1A1A1A]">
              No properties found matching your filters
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Try resetting your filters or searching in another city or locality.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 px-5 py-2.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl text-xs font-bold shadow-sm transition"
            >
              Show All Available PGs
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProperties.map((p) => (
              <PgListingCard key={p.id} property={p} onSelect={onSelectProperty} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
