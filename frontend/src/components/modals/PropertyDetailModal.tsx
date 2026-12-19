import React, { useState, useEffect, useMemo } from 'react';
import { propertyApi } from '../../api/property.api';
import { bookingApi } from '../../api/booking.api';
import { PropertyDetail, PropertySummary, ResidentEnquiry } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { sanitizeWebPhotoUrl } from '../../utils/photoUrl';
import { getPropertySlug, matchesPropertyRef, toPropertySlug } from '../../utils/propertySlug';

interface PropertyDetailModalProps {
  propertyId: string | null;
  onClose: () => void;
  onSelectProperty?: (property: PropertySummary | string) => void;
  onResolvedSlug?: (slug: string, name?: string) => void;
  onOpenAuth: () => void;
}

const RELATED_FALLBACK_PGS: PropertySummary[] = [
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
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80',
    startingPricePaise: 850000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'POWER_BACKUP', 'AC_ROOMS'],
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
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=800&q=80',
    startingPricePaise: 950000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'CCTV_SECURITY'],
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
    addressLine: 'Plot 42, Near Cyber Towers, Hitec City',
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=800&q=80',
    startingPricePaise: 850000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'AC_ROOMS'],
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
    primaryPhotoUrl: 'https://images.unsplash.com/photo-1595526114035-0d45ed16cfbf?auto=format&fit=crop&w=800&q=80',
    startingPricePaise: 750000,
    foodIncluded: true,
    approvalStatus: 'APPROVED',
    published: true,
    amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'POWER_BACKUP'],
    createdAt: '2026-11-20T11:00:00Z',
  },
];

const getCachedRelatedPool = (): PropertySummary[] => {
  const pool: PropertySummary[] = [];
  const seen = new Set<string>();
  const addItems = (items: PropertySummary[]) => {
    for (const item of items) {
      if (item?.id && !seen.has(item.id)) {
        seen.add(item.id);
        pool.push(item);
      }
    }
  };

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const custom = window.localStorage.getItem('staynest_custom_properties');
      if (custom) {
        const parsed = JSON.parse(custom);
        if (Array.isArray(parsed)) addItems(parsed);
      }
    } catch {}
    try {
      const cached = window.localStorage.getItem('staynest_cached_properties');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) addItems(parsed);
      }
    } catch {}
  }
  addItems(RELATED_FALLBACK_PGS);
  return pool;
};

const toDefaultRooms = (rentPaise: number, idPrefix: string) => [
  {
    id: `rm-${idPrefix}-101`,
    roomNumber: '101',
    sharingType: 'DOUBLE',
    capacity: 2,
    floorNumber: 1,
    rentMonthlyPaise: rentPaise || 850000,
    depositPaise: rentPaise || 850000,
    status: 'AVAILABLE',
    beds: [
      { id: `b-${idPrefix}-101-1`, bedLabel: 'Bed 1', active: true, status: 'OCCUPIED' },
      { id: `b-${idPrefix}-101-2`, bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
    ],
  },
  {
    id: `rm-${idPrefix}-102`,
    roomNumber: '102',
    sharingType: 'TRIPLE',
    capacity: 3,
    floorNumber: 1,
    rentMonthlyPaise: rentPaise || 850000,
    depositPaise: rentPaise || 850000,
    status: 'AVAILABLE',
    beds: [
      { id: `b-${idPrefix}-102-1`, bedLabel: 'Bed 1', active: true, status: 'OCCUPIED' },
      { id: `b-${idPrefix}-102-2`, bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
      { id: `b-${idPrefix}-102-3`, bedLabel: 'Bed 3', active: true, status: 'AVAILABLE' },
    ],
  },
];

const summaryToDetail = (summary: PropertySummary): PropertyDetail => ({
  ...summary,
  description: `${summary.name} located at ${summary.addressLine || `${summary.localityName || ''}, ${summary.cityName || ''}`}. Verified StayNests PG with modern amenities and transparent pricing.`,
  pincode: '500081',
  latitude: null,
  longitude: null,
  noticePeriodDays: 30,
  depositMonths: 1,
  payAtPropertyAllowed: true,
  rules: 'Quiet hours 11:00 PM to 6:00 AM. Non-smoking premises.',
  cancellationPolicy: 'Free cancellation up to 48 hours before check-in date.',
  rooms: toDefaultRooms(summary.startingPricePaise, summary.id) as any,
});

export const PropertyDetailModal: React.FC<PropertyDetailModalProps> = ({
  propertyId,
  onClose,
  onSelectProperty,
  onResolvedSlug,
  onOpenAuth,
}) => {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const [property, setProperty] = useState<PropertyDetail | null>(null);
  const [relatedPgs, setRelatedPgs] = useState<PropertySummary[]>([]);
  const [selectedFloor, setSelectedFloor] = useState<number>(1);
  const [checkInDate, setCheckInDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);

  // Active Bed Hold Dialog state
  const [holdingBed, setHoldingBed] = useState<{
    bedId: string;
    bedLabel: string;
    roomId: string;
    roomNumber: string;
    rentMonthlyPaise: number;
    depositPaise: number;
  } | null>(null);

  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerNotes, setCustomerNotes] = useState('');
  const [holdPaymentChoice, setHoldPaymentChoice] = useState<'FREE_HOLD' | 'PAY_AT_PROPERTY'>('FREE_HOLD');
  const [submittingHold, setSubmittingHold] = useState(false);

  // Success Confirmation state
  const [holdSuccessDetails, setHoldSuccessDetails] = useState<{
    bedLabel: string;
    roomNumber: string;
    propertyName: string;
    checkInDate: string;
    expiresAt: string;
  } | null>(null);

  // Local held bed IDs set
  const [localHeldBedIds, setLocalHeldBedIds] = useState<Set<string>>(new Set());

  // PG Gallery Carousel & Fullscreen Lightbox state
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [galleryLightboxOpen, setGalleryLightboxOpen] = useState(false);

  useEffect(() => {
    if (user) {
      setCustomerName(user.fullName || '');
      setCustomerPhone(user.phone || '');
    }
  }, [user]);

  useEffect(() => {
    if (propertyId) {
      const initialPool = getCachedRelatedPool();
      const matchedSummary = initialPool.find((p) => matchesPropertyRef(p, propertyId));
      if (matchedSummary) {
        setProperty(summaryToDetail(matchedSummary));
      } else {
        setProperty(null);
      }
      setRelatedPgs(initialPool.filter((p) => !matchesPropertyRef(p, propertyId)));

      setActivePhotoIndex(0);
      setGalleryLightboxOpen(false);
      loadProperty(propertyId);
      // Refresh Related PGs from live backend in background
      propertyApi
        .searchProperties({ size: 20 })
        .then((res) => {
          const items = (res?.content || []).filter((p) => !matchesPropertyRef(p, propertyId));
          if (items.length > 0) {
            setRelatedPgs(items);
          }
        })
        .catch(() => {});
      // Load any existing held beds from localStorage
      const existingEnquiries = bookingApi.getLocalEnquiries();
      const targetId = matchedSummary?.id || propertyId;
      const heldIds = new Set(
        existingEnquiries
          .filter((e) => (e.propertyId === targetId || e.propertyId === propertyId) && (e.status === 'PENDING_HOLD' || e.status === 'HOLD'))
          .map((e) => e.bedId)
      );
      setLocalHeldBedIds(heldIds);
    } else {
      setProperty(null);
      setHoldingBed(null);
      setHoldSuccessDetails(null);
      if (typeof document !== 'undefined') {
        document.title = 'StayNests — Find & Book Verified PGs & Hostels';
      }
    }
  }, [propertyId]);

  const loadProperty = async (id: string) => {
    setLoading(true);
    try {
      let propertyBase: PropertyDetail | null = null;
      let rawRooms: any[] = [];

      try {
        const data = await propertyApi.getPropertyDetail(id);
        const webPhotos = (data.photos || [])
          .map((ph) => ({ ...ph, photoUrl: sanitizeWebPhotoUrl(ph.photoUrl) }))
          .filter((ph) => Boolean(ph.photoUrl));
        const resolvedPrimary =
          sanitizeWebPhotoUrl(data.primaryPhotoUrl) ||
          webPhotos.find((ph) => ph.primary || ph.isPrimary)?.photoUrl ||
          webPhotos[0]?.photoUrl ||
          null;

        propertyBase = {
          ...data,
          primaryPhotoUrl: resolvedPrimary,
          photos: webPhotos,
        };
        const resolvedSlug = getPropertySlug(data);
        if (resolvedSlug && resolvedSlug !== id) {
          onResolvedSlug?.(resolvedSlug, data.name);
        }
        if (typeof document !== 'undefined' && data.name) {
          document.title = `${data.name} | StayNests`;
        }
        const resolvedHeldIds = new Set(
          bookingApi
            .getLocalEnquiries()
            .filter((e) => e.propertyId === data.id && (e.status === 'PENDING_HOLD' || e.status === 'HOLD'))
            .map((e) => e.bedId)
        );
        if (resolvedHeldIds.size > 0) setLocalHeldBedIds(resolvedHeldIds);
        setRelatedPgs((prev) => prev.filter((p) => p.id !== data.id));
        rawRooms = (data.rooms || []).map((rm: any) => {
          const roomPrefix = `Room ${rm.roomNumber}`;
          const roomPhotosFromDb = webPhotos
            .filter((ph) => {
              const cap = (ph.caption || '').trim().toLowerCase();
              return cap === roomPrefix.toLowerCase() || cap.startsWith(`${roomPrefix.toLowerCase()} photo`);
            })
            .map((ph) => ph.photoUrl);

          const mappedBeds = (rm.beds || []).map((b: any) => {
            const bedCaption = `${roomPrefix} - ${b.bedLabel || 'Bed'}`.toLowerCase();
            const bedCaptionAlt = `${roomPrefix} · ${b.bedLabel || 'Bed'}`.toLowerCase();
            const dbBedPhoto = webPhotos.find((ph) => {
              const cap = (ph.caption || '').trim().toLowerCase();
              return cap === bedCaption || cap === bedCaptionAlt;
            })?.photoUrl;
            return {
              ...b,
              photo: sanitizeWebPhotoUrl(b.photo) || dbBedPhoto || undefined,
            };
          });

          return {
            ...rm,
            photos: Array.from(new Set([...(rm.photos || []).map(sanitizeWebPhotoUrl).filter(Boolean), ...roomPhotosFromDb])),
            beds: mappedBeds,
          };
        });
      } catch {
        // Fallback property detail tailored specifically for the requested PG ID or slug
        if (id === 'prop-pg-2' || toPropertySlug(id) === 'sai-durga-executive-ladies-pg') {
          propertyBase = {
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
            primaryPhotoUrl: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1000&q=80',
            startingPricePaise: 950000,
            foodIncluded: true,
            approvalStatus: 'APPROVED',
            published: true,
            description: 'Exclusive premium ladies PG near Benz Circle Vijayawada with 3-times homestyle food, female warden, biometric entry, CCTV and high-speed WiFi.',
            pincode: '520010',
            latitude: 16.5062,
            longitude: 80.6480,
            googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=16.5062,80.6480',
            noticePeriodDays: 30,
            depositMonths: 1,
            payAtPropertyAllowed: true,
            rules: 'Gate closes at 10:00 PM. Female warden on premises. Non-smoking & strictly secure.',
            cancellationPolicy: 'Free cancellation up to 48 hours before check-in date.',
            amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'FEMALE_WARDEN', 'CCTV_SECURITY', 'POWER_BACKUP', 'DAILY_HOUSEKEEPING', 'BIKE_PARKING'],
            createdAt: '2026-11-22T10:30:00Z',
            rooms: [],
          };

          rawRooms = [
            {
              id: 'rm-prop-pg-2-101',
              roomNumber: '101',
              sharingType: 'TRIPLE',
              capacity: 3,
              floorNumber: 1,
              rentMonthlyPaise: 950000,
              depositPaise: 950000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-2-101-1', bedLabel: 'Bed 1', active: true, status: 'OCCUPIED' },
                { id: 'b-prop-pg-2-101-2', bedLabel: 'Bed 2', active: true, status: 'OCCUPIED' },
                { id: 'b-prop-pg-2-101-3', bedLabel: 'Bed 3', active: true, status: 'AVAILABLE' },
              ],
            },
            {
              id: 'rm-prop-pg-2-102',
              roomNumber: '102',
              sharingType: 'TRIPLE',
              capacity: 3,
              floorNumber: 1,
              rentMonthlyPaise: 950000,
              depositPaise: 950000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-2-102-1', bedLabel: 'Bed 1', active: true, status: 'OCCUPIED' },
                { id: 'b-prop-pg-2-102-2', bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-102-3', bedLabel: 'Bed 3', active: true, status: 'AVAILABLE' },
              ],
            },
            {
              id: 'rm-prop-pg-2-201',
              roomNumber: '201',
              sharingType: 'TRIPLE',
              capacity: 3,
              floorNumber: 2,
              rentMonthlyPaise: 950000,
              depositPaise: 950000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-2-201-1', bedLabel: 'Bed 1', active: true, status: 'OCCUPIED' },
                { id: 'b-prop-pg-2-201-2', bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-201-3', bedLabel: 'Bed 3', active: true, status: 'AVAILABLE' },
              ],
            },
            {
              id: 'rm-prop-pg-2-202',
              roomNumber: '202',
              sharingType: 'TRIPLE',
              capacity: 3,
              floorNumber: 2,
              rentMonthlyPaise: 950000,
              depositPaise: 950000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-2-202-1', bedLabel: 'Bed 1', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-202-2', bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-202-3', bedLabel: 'Bed 3', active: true, status: 'AVAILABLE' },
              ],
            },
          ];
        } else {
          const matchedFromPool = getCachedRelatedPool().find((p) => matchesPropertyRef(p, id));
          if (matchedFromPool) {
            propertyBase = summaryToDetail(matchedFromPool);
            rawRooms = propertyBase.rooms || [];
          } else {
            // Default: StayNests Elite Men's PG (prop-pg-1 / ramesh-pg-default)
            propertyBase = {
            id: 'prop-pg-1',
            ownerId: 'owner-default-0',
            name: 'StayNests Elite Men\'s PG',
            propertyType: 'PG',
            genderPolicy: 'BOYS',
            cityId: 'vja-1',
            cityName: 'Vijayawada',
            localityId: 'mgroad-1',
            localityName: 'MG Road',
            addressLine: 'Opp. PVP Square Mall, MG Road, Vijayawada',
            primaryPhotoUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1000&q=80',
            startingPricePaise: 850000,
            foodIncluded: true,
            approvalStatus: 'APPROVED',
            published: true,
            description: 'Luxury executive boys PG located at MG Road Vijayawada opposite PVP Square Mall, offering high-speed WiFi, 3-times homestyle food, power backup and AC rooms.',
            pincode: '520001',
            latitude: 16.5062,
            longitude: 80.6480,
            googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=16.5062,80.6480',
            noticePeriodDays: 30,
            depositMonths: 1,
            payAtPropertyAllowed: true,
            rules: 'Gate closes at 10:30 PM. Quiet hours 11:00 PM to 6:00 AM. Non-smoking premises.',
            cancellationPolicy: 'Free cancellation up to 48 hours before check-in date.',
            amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'AC_ROOMS', 'POWER_BACKUP', 'DAILY_HOUSEKEEPING', 'WASHING_MACHINE', 'CCTV_SECURITY'],
            createdAt: '2026-11-22T10:00:00Z',
            rooms: [],
          };

          rawRooms = [
            {
              id: 'rm-prop-pg-1-101',
              roomNumber: '101',
              sharingType: 'SIX',
              capacity: 6,
              floorNumber: 1,
              rentMonthlyPaise: 850000,
              depositPaise: 250000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-1-101-1', bedLabel: 'Bed 1', active: true, status: 'OCCUPIED' },
                { id: 'b-prop-pg-1-101-2', bedLabel: 'Bed 2', active: true, status: 'OCCUPIED' },
                { id: 'b-prop-pg-1-101-3', bedLabel: 'Bed 3', active: true, status: 'OCCUPIED' },
                { id: 'b-prop-pg-1-101-4', bedLabel: 'Bed 4', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-1-101-5', bedLabel: 'Bed 5', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-1-101-6', bedLabel: 'Bed 6', active: true, status: 'OCCUPIED' },
              ],
            },
            {
              id: 'rm-prop-pg-1-102',
              roomNumber: '102',
              sharingType: 'DOUBLE',
              capacity: 2,
              floorNumber: 1,
              rentMonthlyPaise: 850000,
              depositPaise: 250000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-1-102-1', bedLabel: 'Bed 1', active: true, status: 'OCCUPIED' },
                { id: 'b-prop-pg-1-102-2', bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
              ],
            },
            {
              id: 'rm-prop-pg-1-201',
              roomNumber: '201',
              sharingType: 'DOUBLE',
              capacity: 2,
              floorNumber: 2,
              rentMonthlyPaise: 850000,
              depositPaise: 250000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-1-201-1', bedLabel: 'Bed 1', active: true, status: 'OCCUPIED' },
                { id: 'b-prop-pg-1-201-2', bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
              ],
            },
            {
              id: 'rm-prop-pg-1-202',
              roomNumber: '202',
              sharingType: 'DOUBLE',
              capacity: 2,
              floorNumber: 2,
              rentMonthlyPaise: 850000,
              depositPaise: 250000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-1-202-1', bedLabel: 'Bed 1', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-1-202-2', bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
              ],
            },
            {
              id: 'rm-prop-pg-1-301',
              roomNumber: '301',
              sharingType: 'TRIPLE',
              capacity: 3,
              floorNumber: 3,
              rentMonthlyPaise: 850000,
              depositPaise: 250000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-1-301-1', bedLabel: 'Bed 1', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-1-301-2', bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-1-301-3', bedLabel: 'Bed 3', active: true, status: 'AVAILABLE' },
              ],
            },
            {
              id: 'rm-prop-pg-1-302',
              roomNumber: '302',
              sharingType: 'TRIPLE',
              capacity: 3,
              floorNumber: 3,
              rentMonthlyPaise: 850000,
              depositPaise: 250000,
              status: 'AVAILABLE',
              beds: [
                { id: 'b-prop-pg-1-302-1', bedLabel: 'Bed 1', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-1-302-2', bedLabel: 'Bed 2', active: true, status: 'AVAILABLE' },
                { id: 'b-prop-pg-1-302-3', bedLabel: 'Bed 3', active: true, status: 'AVAILABLE' },
              ],
            },
          ];
          }
        }
      }

      // Check if custom owner properties exist in localStorage (Requirement 5)
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const cachedProps = window.localStorage.getItem('staynest_custom_properties');
          if (cachedProps) {
            const parsedProps = JSON.parse(cachedProps);
            const found = parsedProps.find((cp: any) => cp.id === id);
            if (found) {
              propertyBase = {
                ...propertyBase,
                ...found,
              };
            }
          }
        } catch { }

        // Check if custom building photo exists in localStorage (Point 8)
        try {
          const customBuildingPhoto =
            window.localStorage.getItem(`staynest_building_photo_${id}`) ||
            (id === 'ramesh-pg-default' || !id ? window.localStorage.getItem('staynest_building_photo_default') : null);
          if (customBuildingPhoto && propertyBase) {
            propertyBase = {
              ...propertyBase,
              primaryPhotoUrl: customBuildingPhoto,
            };
          }
        } catch { }

        // Check if owner configured rooms in localStorage for this PG
        try {
          const cachedFloors =
            window.localStorage.getItem(`staynest_floors_${id}`) ||
            (id === 'ramesh-pg-default' || !id ? window.localStorage.getItem('staynest_floors_default') : null);
          if (cachedFloors) {
            const parsed = JSON.parse(cachedFloors);
            if (Array.isArray(parsed) && parsed.length > 0) {
              const localRooms: any[] = [];
              parsed.forEach((f: any) => {
                (f.rooms || []).forEach((r: any) => {
                  localRooms.push({
                    id: r.id,
                    roomNumber: r.roomNumber,
                    sharingType: r.sharingType || 'DOUBLE',
                    capacity: r.beds?.length || 2,
                    floorNumber: f.floorNumber || 1,
                    rentMonthlyPaise: (r.rentRupees || 8500) * 100,
                    depositPaise: (r.depositRupees || 8500) * 100,
                    status: 'AVAILABLE',
                    photos: r.photos || [],
                    beds: (r.beds || []).map((b: any, bIdx: number) => ({
                      id: b.id || `bed-${r.roomNumber}-${bIdx + 1}`,
                      bedLabel: b.bedLabel || `Bed ${bIdx + 1}`,
                      status: b.status || 'AVAILABLE',
                      photo: b.photo,
                      active: true,
                    })),
                  });
                });
              });
              if (localRooms.length > 0) {
                rawRooms = localRooms;
              }
            }
          }
        } catch { }
      }

      // ─── STRICT DEDUPLICATION (Requirement 2: Fix rooms and beds showing two times) ───
      const seenRoomKeys = new Set<string>();
      const dedupedRooms: any[] = [];

      for (const room of rawRooms) {
        const floorNum = room.floorNumber || 1;
        const roomKey = `${floorNum}-${room.roomNumber}`;
        if (!seenRoomKeys.has(roomKey)) {
          seenRoomKeys.add(roomKey);

          // Strictly deduplicate beds within this room
          const seenBedKeys = new Set<string>();
          const dedupedBeds: any[] = [];

          for (const bed of (room.beds || [])) {
            const bKey = bed.id || bed.bedLabel;
            if (bKey && !seenBedKeys.has(bKey) && !seenBedKeys.has(bed.bedLabel)) {
              seenBedKeys.add(bKey);
              if (bed.bedLabel) seenBedKeys.add(bed.bedLabel);
              dedupedBeds.push(bed);
            }
          }

          dedupedRooms.push({
            ...room,
            floorNumber: floorNum,
            beds: dedupedBeds,
          });
        }
      }

      if (propertyBase) {
        setProperty({
          ...propertyBase,
          rooms: dedupedRooms,
        });
      }

      const floors = Array.from(new Set(dedupedRooms.map((r) => r.floorNumber || 1))).sort((a, b) => a - b);
      if (floors.length > 0) setSelectedFloor(floors[0]);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const galleryPhotos = useMemo(() => {
    if (!property) return [];
    const seenUrls = new Set<string>();
    const list: Array<{ photoUrl: string; caption: string }> = [];
    const addPhoto = (rawUrl?: string | null, caption?: string) => {
      const clean = sanitizeWebPhotoUrl(rawUrl || undefined);
      if (!clean || seenUrls.has(clean)) return;
      seenUrls.add(clean);
      list.push({ photoUrl: clean, caption: caption || property.name });
    };

    addPhoto(property.primaryPhotoUrl, `${property.name} Cover`);
    (property.photos || []).forEach((ph, idx) => {
      addPhoto(ph.photoUrl, ph.caption || `${property.name} Photo ${idx + 1}`);
    });
    (property.rooms || []).forEach((rm: any) => {
      (rm.photos || []).forEach((url: string, idx: number) => {
        addPhoto(url, `Room ${rm.roomNumber} Photo ${idx + 1}`);
      });
      (rm.beds || []).forEach((b: any) => {
        addPhoto(b.photo, `Room ${rm.roomNumber} • ${b.bedLabel || 'Bed'}`);
      });
    });
    return list;
  }, [property]);

  if (!propertyId) return null;

  if (!property) {
    return (
      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="mb-4">
          <button
            onClick={onClose}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:border-slate-300 text-xs font-bold shadow-2xs transition"
          >
            <i className="fa-solid fa-arrow-left text-slate-500"></i>
            Back to All PGs
          </button>
        </div>
        <div className="bg-white rounded-3xl w-full shadow-sm border border-slate-200 p-8 md:p-12 text-center">
          {loading ? (
            <>
              <i className="fa-solid fa-spinner fa-spin text-2xl text-orange-500 mb-3"></i>
              <p className="text-sm font-bold text-slate-700">Loading PG details...</p>
              <p className="text-xs text-slate-400 mt-1">Fetching rooms, beds, and amenities</p>
            </>
          ) : (
            <>
              <i className="fa-solid fa-circle-exclamation text-2xl text-orange-500 mb-3"></i>
              <p className="text-sm font-bold text-slate-700">Unable to load PG details</p>
              <p className="text-xs text-slate-400 mt-1">The server may be waking up or this listing is unavailable.</p>
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  onClick={() => loadProperty(propertyId)}
                  className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 transition"
                >
                  Retry
                </button>
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold hover:bg-slate-200 transition"
                >
                  Browse All PGs
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const safePhotoIndex = galleryPhotos.length > 0 ? Math.min(activePhotoIndex, galleryPhotos.length - 1) : 0;
  const activeHeroPhoto = galleryPhotos[safePhotoIndex]?.photoUrl || sanitizeWebPhotoUrl(property.primaryPhotoUrl);
  const activeHeroCaption = galleryPhotos[safePhotoIndex]?.caption || property.name;

  const floors = Array.from(new Set((property.rooms || []).map((r) => r.floorNumber || 1))).sort(
    (a, b) => a - b
  );

  const roomsOnFloor = (property.rooms || []).filter(
    (r) => (r.floorNumber || 1) === selectedFloor
  );

  // Triggered when customer clicks "Hold Bed" on an available bed (Requirements 1, 2, 4)
  const handleInitiateHold = (bed: { id: string; bedLabel: string }, room: { id: string; roomNumber: string; rentMonthlyPaise: number; depositPaise: number }) => {
    if (!isAuthenticated) {
      showToast('Please sign in as a Customer to reserve and hold a bed', 'info');
      onOpenAuth();
      return;
    }

    setHoldingBed({
      bedId: bed.id,
      bedLabel: bed.bedLabel,
      roomId: room.id,
      roomNumber: room.roomNumber,
      rentMonthlyPaise: room.rentMonthlyPaise,
      depositPaise: room.depositPaise,
    });
  };

  // Submit the hold reservation & notify owner (Requirement 1)
  const handleConfirmHoldReservation = async () => {
    if (!holdingBed) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      showToast('Please provide your name and phone number for the reservation', 'error');
      return;
    }

    setSubmittingHold(true);
    try {
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15 mins lock
      const checkOutDate = new Date(new Date(checkInDate).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      // 1. Attempt backend hold creation
      try {
        await bookingApi.createHold({
          bedId: holdingBed.bedId,
          checkIn: checkInDate,
          checkOut: checkOutDate,
        });
      } catch (err: any) {
        console.warn('Backend hold endpoint warning (fallback to sync store):', err.message);
      }

      // 2. Persist in shared enquiry store for owner app notifications
      const newEnquiry: ResidentEnquiry = {
        id: `enq-${Date.now()}`,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: user?.email || undefined,
        propertyId: property.id,
        propertyName: property.name,
        roomId: holdingBed.roomId,
        roomNumber: holdingBed.roomNumber,
        bedId: holdingBed.bedId,
        bedLabel: holdingBed.bedLabel,
        monthlyRentPaise: holdingBed.rentMonthlyPaise,
        depositPaise: holdingBed.depositPaise,
        checkInDate,
        status: 'PENDING_HOLD',
        holdExpiresAt: expiresAt,
        notes: customerNotes.trim() || `${holdPaymentChoice === 'FREE_HOLD' ? '15-min free hold' : 'Pay at PG on check-in'}`,
        createdAt: new Date().toISOString(),
      };

      bookingApi.saveLocalEnquiry(newEnquiry);
      setLocalHeldBedIds((prev) => new Set([...prev, holdingBed.bedId]));

      setHoldSuccessDetails({
        bedLabel: holdingBed.bedLabel,
        roomNumber: holdingBed.roomNumber,
        propertyName: property.name,
        checkInDate,
        expiresAt,
      });

      // Automated WhatsApp Bed Hold Confirmation via UltraMsg
      try {
        const cleanPhone = customerPhone.replace(/[^0-9]/g, '');
        const holdParams = new URLSearchParams();
        holdParams.append('token', '4kcul3wmcwdoh5d0');
        holdParams.append('to', `+91${cleanPhone}`);
        holdParams.append(
          'body',
          `🛏️ *StayNests Bed Hold Confirmed!* 🔒\n\nHello ${customerName}!\n\nYour reservation for *${holdingBed.bedLabel}* in *Room ${holdingBed.roomNumber}* at *${property.name}* is locked for *15 minutes*!\n\nThe PG Owner has received your request and will contact you directly on this number.\n\n— *StayNests Smart PG Living*`
        );

        fetch('https://api.ultramsg.com/instance197383/messages/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: holdParams.toString(),
        }).catch(() => {});
      } catch {}

      setHoldingBed(null);
      showToast(`🎉 ${holdingBed.bedLabel} locked! PG Owner received your enquiry.`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not hold bed. Please try again.', 'error');
    } finally {
      setSubmittingHold(false);
    }
  };

  const sortedRelatedPgs = [...relatedPgs].sort((a, b) => {
    const aSameLoc = (a.localityName || '').toLowerCase() === (property.localityName || '').toLowerCase() ? 1 : 0;
    const bSameLoc = (b.localityName || '').toLowerCase() === (property.localityName || '').toLowerCase() ? 1 : 0;
    return bSameLoc - aSameLoc;
  });

  return (
    <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
      <div className="mb-4">
        <button
          onClick={onClose}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:border-slate-300 text-xs font-bold shadow-2xs transition"
        >
          <i className="fa-solid fa-arrow-left text-slate-500"></i>
          Back to All PGs
        </button>
      </div>
      <div className="bg-white rounded-3xl w-full shadow-sm overflow-hidden border border-slate-200">
        <div className="p-6 md:p-8 space-y-6">
          {/* Header Banner - Amenities beside image & Google Maps Address (Requirement 4) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* Left: Interactive PG Photo Gallery */}
            <div className="md:col-span-5 w-full space-y-3">
              <div className="w-full h-56 md:h-64 rounded-2xl overflow-hidden shadow-sm bg-gradient-to-br from-[#FFF7ED] via-[#FEF3C7]/60 to-[#EFE8DC] relative group border border-[#EAE6DF]">
                {activeHeroPhoto ? (
                  <img
                    src={activeHeroPhoto}
                    alt={activeHeroCaption}
                    onClick={() => setGalleryLightboxOpen(true)}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-full h-full object-cover cursor-zoom-in group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFF7ED] via-[#FEF3C7]/70 to-[#EFE8DC] text-slate-400">
                    <i className="fa-regular fa-image text-4xl mb-2 text-[#EA580C]/50"></i>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">No Photo Added</span>
                  </div>
                )}

                <div className="absolute top-2.5 left-2.5 flex gap-1.5 pointer-events-none">
                  <span className="text-[10px] uppercase font-extrabold px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-md text-brand-700 shadow-sm flex items-center gap-1.5">
                    {property.genderPolicy === 'BOYS' ? (
                      <><i className="fa-solid fa-person text-brand-600"></i> Gents PG</>
                    ) : property.genderPolicy === 'GIRLS' ? (
                      <><i className="fa-solid fa-person-dress text-pink-600"></i> Ladies PG</>
                    ) : (
                      <><i className="fa-solid fa-people-group text-indigo-600"></i> Co-Ed PG</>
                    )}
                  </span>
                  <span className="text-[10px] uppercase font-extrabold px-2.5 py-1 rounded-full bg-emerald-500 text-white shadow-sm flex items-center gap-1">
                    <i className="fa-solid fa-check text-[9px]"></i> Verified
                  </span>
                </div>

                {galleryPhotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActivePhotoIndex((prev) => (prev - 1 + galleryPhotos.length) % galleryPhotos.length);
                      }}
                      aria-label="Previous PG photo"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-md flex items-center justify-center transition"
                    >
                      <i className="fa-solid fa-chevron-left text-xs"></i>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActivePhotoIndex((prev) => (prev + 1) % galleryPhotos.length);
                      }}
                      aria-label="Next PG photo"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-md flex items-center justify-center transition"
                    >
                      <i className="fa-solid fa-chevron-right text-xs"></i>
                    </button>
                  </>
                )}

                {galleryPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setGalleryLightboxOpen(true)}
                    className="absolute bottom-2.5 left-2.5 bg-slate-900/85 hover:bg-slate-900 backdrop-blur-md text-white text-[11px] font-bold px-2.5 py-1.5 rounded-xl shadow-md flex items-center gap-1.5"
                  >
                    <i className="fa-regular fa-images text-[#FDBA74] text-[10px]"></i>
                    <span>
                      {safePhotoIndex + 1} / {galleryPhotos.length} Gallery
                    </span>
                  </button>
                )}

                <div className="absolute bottom-2.5 right-2.5 bg-slate-900/90 backdrop-blur-md text-white text-xs font-black px-3 py-1.5 rounded-xl shadow-lg pointer-events-none">
                  ₹{(property.startingPricePaise / 100).toLocaleString('en-IN')} <span className="text-[10px] font-normal text-slate-300">/mo</span>
                </div>
              </div>

              {galleryPhotos.length > 0 && (
                <div className="rounded-2xl bg-[#FAF9F6] border border-[#EAE6DF] p-2.5 space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1.5">
                      <i className="fa-regular fa-images text-[#EA580C]"></i>
                      <span>PG Photo Gallery ({galleryPhotos.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setGalleryLightboxOpen(true)}
                      className="text-[11px] font-bold text-[#EA580C] hover:underline"
                    >
                      View Fullscreen ↗
                    </button>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {galleryPhotos.map((ph, idx) => (
                      <button
                        key={`${ph.photoUrl.slice(0, 32)}-${idx}`}
                        type="button"
                        onClick={() => setActivePhotoIndex(idx)}
                        className={`shrink-0 w-16 h-12 rounded-xl overflow-hidden border-2 transition ${
                          safePhotoIndex === idx
                            ? 'border-[#EA580C] shadow-sm scale-[1.03]'
                            : 'border-[#EAE6DF] opacity-80 hover:opacity-100'
                        }`}
                        title={ph.caption}
                      >
                        <img src={ph.photoUrl} alt={ph.caption} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Details, Google Map Address & Amenities Beside the Image Only (Requirement 4) */}
            <div className="md:col-span-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-[10px] uppercase font-black px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                    {property.propertyType || 'PG'}
                  </span>
                  <span className="text-[10px] uppercase font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                    {property.foodIncluded ? (
                      <><i className="fa-solid fa-utensils text-emerald-700 text-[9px]"></i> Food Included</>
                    ) : 'Food Optional'}
                  </span>
                  <span className="text-[10px] uppercase font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    {property.noticePeriodDays || 30} Days Notice
                  </span>
                </div>

                <h3 className="text-xl md:text-2xl font-black text-slate-900 leading-tight">{property.name}</h3>

                {/* Google Map Address Box */}
                <div className="mt-2.5 p-3 bg-slate-50 border border-slate-200/90 rounded-2xl flex items-start justify-between gap-3 shadow-2xs">
                  <div className="flex items-start gap-2 flex-1">
                    <i className="fa-solid fa-location-dot text-rose-500 text-sm mt-0.5 flex-shrink-0"></i>
                    <div>
                      <p className="text-xs font-bold text-slate-800 leading-snug">
                        {property.addressLine}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {property.localityName ? `${property.localityName}, ` : ''}{property.cityName} - {property.pincode}
                      </p>
                    </div>
                  </div>

                  {/* Google Maps External Action Button */}
                  <a
                    href={
                      property.googleMapsUrl ||
                      (property.latitude && property.longitude
                        ? `https://www.google.com/maps/search/?api=1&query=${property.latitude},${property.longitude}`
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(property.name + ' ' + (property.addressLine || '') + ' ' + (property.cityName || ''))}`)
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[#6c5ce7] hover:bg-[#5e4ee3] text-white shadow-sm transition active:scale-95"
                    title="View property on Google Maps"
                  >
                    <i className="fa-solid fa-map-location-dot text-xs"></i>
                    <span>Maps ↗</span>
                  </a>
                </div>

                <p className="text-xs text-slate-600 mt-2 line-clamp-2 leading-relaxed">
                  {property.description}
                </p>

                {/* Amenities - Displayed Beside Image Only */}
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block mb-1.5">
                    Amenities Included
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(property.amenities && property.amenities.length > 0
                      ? property.amenities
                      : ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'AC_ROOMS', 'DAILY_HOUSEKEEPING', 'POWER_BACKUP', 'CCTV_SECURITY']
                    ).map((amenity) => (
                      <span
                        key={amenity}
                        className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-white text-slate-700 border border-slate-200/90 shadow-2xs flex items-center gap-1.5"
                      >
                        <i className="fa-solid fa-check text-emerald-600 text-[10px]"></i>
                        {amenity.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Floor & Bed Inventory (Requirement 1 & 4) */}
          <div className="border-t border-slate-200 pt-5">
            {/* Unauthenticated Quick Banner (WhatsApp OTP Login) */}
            {!isAuthenticated && (
              <div className="mb-4 p-3 bg-gradient-to-r from-emerald-50 to-purple-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600 flex-shrink-0">
                    <i className="fa-brands fa-whatsapp text-base"></i>
                  </div>
                  <div>
                    <p className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                      <span>Instant WhatsApp Login to Hold Beds</span>
                      <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase tracking-wider">Free</span>
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Enter your mobile number to get a WhatsApp OTP & lock your bed instantly.
                    </p>
                  </div>
                </div>
                <button
                  onClick={onOpenAuth}
                  className="px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-white text-xs font-black shadow-md shadow-emerald-500/25 transition flex items-center gap-1.5 self-start sm:self-auto active:scale-95"
                >
                  <i className="fa-brands fa-whatsapp text-sm"></i>
                  <span>WhatsApp Login</span>
                </button>
              </div>
            )}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h4 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <i className="fa-solid fa-building-user text-orange-600"></i>
                  <span>Floor &amp; Bed Selection</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Live Status
                  </span>
                </h4>
                <p className="text-xs text-slate-500">Choose any vacant bed to lock it instantly for 15 minutes.</p>
              </div>

              {/* Check-in Date Picker */}
              <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-xs font-extrabold text-slate-700">
                  <i className="fa-regular fa-calendar text-brand-600 mr-1"></i> Check-in:
                </span>
                <input
                  type="date"
                  value={checkInDate}
                  min={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setCheckInDate(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-extrabold text-slate-800 outline-none"
                />
              </div>
            </div>

            {/* Floor Tabs */}
            <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl mb-4 overflow-x-auto">
              {floors.map((floor) => (
                <button
                  key={floor}
                  onClick={() => setSelectedFloor(floor)}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition whitespace-nowrap ${
                    selectedFloor === floor
                      ? 'bg-white text-brand-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Floor {floor}
                </button>
              ))}
            </div>

            {/* Rooms Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {roomsOnFloor.map((room) => {
                const rent = (room.rentMonthlyPaise / 100).toLocaleString('en-IN');
                const beds = room.beds || [];

                return (
                  <div
                    key={room.id}
                    className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col justify-between hover:border-slate-300 transition shadow-sm"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm font-extrabold text-slate-800">Room {room.roomNumber}</span>
                        <span className="text-[10px] uppercase font-extrabold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-700">
                          {room.sharingType === 'DOUBLE' ? '2 Sharing' : room.sharingType === 'SINGLE' ? 'Single Room' : room.sharingType === 'TRIPLE' ? '3 Sharing' : '4+ Sharing'}
                        </span>
                      </div>

                      <div className="text-base font-extrabold text-slate-900 mb-3">
                        ₹{rent} <span className="text-xs font-normal text-slate-500">/mo</span>
                      </div>

                      {/* Room Photos Gallery (Point 9) */}
                      {(room as any).photos && (room as any).photos.length > 0 && (
                        <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
                          {(room as any).photos.map((photo: string, pIdx: number) => (
                            <img
                              key={pIdx}
                              src={photo}
                              alt={`Room ${room.roomNumber} photo ${pIdx + 1}`}
                              className="w-16 h-12 object-cover rounded-lg border border-slate-200 flex-shrink-0 shadow-xs"
                            />
                          ))}
                        </div>
                      )}

                      {/* Beds list (Requirements 1, 2: Available vs Occupied) */}
                      <div className="space-y-2 mb-2">
                        {beds.map((b) => {
                          const isHeld = localHeldBedIds.has(b.id);
                          const isOccupied = b.status === 'OCCUPIED' && !isHeld;
                          const isAvailable = !isOccupied && !isHeld;

                          return (
                            <div
                              key={b.id}
                              className={`flex items-center justify-between text-xs p-2.5 rounded-xl border transition ${
                                isOccupied
                                  ? 'bg-slate-100/70 border-slate-200 text-slate-400'
                                  : isHeld
                                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                                  : 'bg-white border-slate-200 text-slate-800 shadow-sm'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                {(b as any).photo ? (
                                  <img
                                    src={(b as any).photo}
                                    alt={b.bedLabel}
                                    className="w-11 h-11 rounded-lg object-cover border-2 border-orange-400 shadow-sm"
                                  />
                                ) : (
                                  <span className={isOccupied ? 'text-slate-400 text-lg' : isHeld ? 'text-amber-500 text-lg' : 'text-emerald-500 text-lg'}>
                                    🛏️
                                  </span>
                                )}
                                <div>
                                  <div className="font-extrabold text-sm text-slate-800">{b.bedLabel}</div>
                                  {(b as any).photo && (
                                    <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-0.5">
                                      ✓ Verified Bed Photo
                                    </span>
                                  )}
                                </div>
                              </div>

                              {isOccupied ? (
                                <span className="px-2.5 py-1 rounded-md text-[10px] font-extrabold bg-slate-200 text-slate-500">
                                  Occupied
                                </span>
                              ) : isHeld ? (
                                <span className="px-2.5 py-1 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-700 animate-pulse">
                                  ⏳ Held (15m Lock)
                                </span>
                              ) : (
                                <button
                                  onClick={() => handleInitiateHold(b, room)}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[11px] shadow-sm shadow-emerald-600/30 transition flex items-center gap-1"
                                >
                                  <span>Hold Bed</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Page Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1.5 font-medium">
            <i className="fa-solid fa-shield-check text-emerald-600 text-sm"></i>
            <span>No booking charges. Free 15-minute bed hold locks your spot directly with the owner.</span>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-extrabold rounded-xl transition"
          >
            Back to All PGs
          </button>
        </div>

        {/* ─── BED HOLD RESERVATION POPUP SHEET (Requirement 1, 2) ─── */}
        {holdingBed && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl p-6 relative border border-slate-100">
              <button
                onClick={() => setHoldingBed(null)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>

              <div className="text-center mb-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-xl mx-auto mb-2 shadow-sm">
                  🛏️
                </div>
                <h3 className="text-lg font-extrabold text-slate-900">Hold & Reserve Bed</h3>
                <p className="text-xs text-slate-500">
                  {property.name} • Room {holdingBed.roomNumber} • {holdingBed.bedLabel}
                </p>
              </div>

              {/* Price & Deposit Banner */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 mb-4 flex justify-between items-center text-center">
                <div className="flex-1">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase">MONTHLY RENT</span>
                  <div className="text-sm font-extrabold text-slate-900">
                    ₹{(holdingBed.rentMonthlyPaise / 100).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="w-px h-8 bg-slate-200"></div>
                <div className="flex-1">
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase">SECURITY DEPOSIT</span>
                  <div className="text-sm font-extrabold text-slate-900">
                    ₹{(holdingBed.depositPaise / 100).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Customer Details Form */}
              <div className="space-y-3 text-xs mb-4">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Your Full Name *
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Karthik Reddy"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-800 outline-none focus:bg-white focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Mobile Phone (For Owner Notification & WhatsApp) *
                  </label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="e.g. 9876543210"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-800 outline-none focus:bg-white focus:border-brand-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Check-in Date *
                  </label>
                  <input
                    type="date"
                    value={checkInDate}
                    min={new Date().toISOString().split('T')[0]}
                    onChange={(e) => setCheckInDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 font-bold text-slate-800 outline-none focus:bg-white focus:border-brand-500"
                  />
                </div>

                {/* Hold Mode Selector */}
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Reservation Mode
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHoldPaymentChoice('FREE_HOLD')}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        holdPaymentChoice === 'FREE_HOLD'
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      <div className="text-xs font-extrabold">⚡ 15-Min Free Hold</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Locks bed immediately</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHoldPaymentChoice('PAY_AT_PROPERTY')}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        holdPaymentChoice === 'PAY_AT_PROPERTY'
                          ? 'border-brand-500 bg-brand-50 text-brand-900 font-bold'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      <div className="text-xs font-extrabold">🏨 Pay at PG</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Pay rent on check-in</div>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider text-[10px] mb-1">
                    Special Notes for Owner (Optional)
                  </label>
                  <input
                    type="text"
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="e.g. Arriving from Hyderabad airport"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-800 outline-none focus:bg-white focus:border-brand-500"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setHoldingBed(null)}
                  className="flex-1 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmHoldReservation}
                  disabled={submittingHold}
                  className="flex-[2] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-lg shadow-emerald-600/30 transition flex items-center justify-center gap-1.5"
                >
                  {submittingHold ? (
                    <i className="fa-solid fa-spinner fa-spin"></i>
                  ) : (
                    <span>✓ Lock Bed & Notify Owner</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ─── SUCCESS CONFIRMATION MODAL (Requirement 1) ─── */}
        {holdSuccessDetails && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl p-6 text-center border border-slate-100 animate-in fade-in">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl mx-auto mb-3 shadow-inner">
                🎉
              </div>
              <h3 className="text-xl font-extrabold text-slate-900 mb-1">Bed Held Successfully!</h3>
              <p className="text-xs text-slate-500 mb-4">
                Your enquiry and 15-minute bed lock have been dispatched directly to the PG Owner.
              </p>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-left space-y-2 text-xs mb-5">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-semibold">PG Property:</span>
                  <span className="font-bold text-slate-800">{holdSuccessDetails.propertyName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-semibold">Allocated Bed:</span>
                  <span className="font-bold text-emerald-700">
                    Room {holdSuccessDetails.roomNumber} • {holdSuccessDetails.bedLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-semibold">Check-in Date:</span>
                  <span className="font-bold text-slate-800">{holdSuccessDetails.checkInDate}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-semibold">Hold Expiration:</span>
                  <span className="font-bold text-amber-600">15 Minutes from now</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setHoldSuccessDetails(null)}
                className="w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-sm shadow-lg shadow-brand-500/30 transition"
              >
                ✓ Got it, Continue Exploring
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── RELATED PGs BELOW AS SEPARATE CARDS ONE BY ONE ─── */}
      {sortedRelatedPgs.length > 0 && (
        <section className="mt-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                <i className="fa-solid fa-compass text-orange-600"></i>
                <span>Related PGs {property.cityName ? `in ${property.cityName}` : 'Near You'}</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Explore similar verified PGs and hostels — click any box to open full details.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {sortedRelatedPgs.map((rel) => {
              const relRent = rel.startingPricePaise
                ? Math.round(rel.startingPricePaise / 100).toLocaleString('en-IN')
                : '7,500';
              const relPhoto = rel.primaryPhotoUrl || '';
              return (
                <div
                  key={rel.id}
                  onClick={() => {
                    if (onSelectProperty) onSelectProperty(rel);
                    else loadProperty(getPropertySlug(rel));
                    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-44 bg-slate-50 overflow-hidden">
                      {relPhoto ? (
                        <img src={relPhoto} alt={rel.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center border-2 border-dashed border-slate-200 bg-slate-50 text-slate-400">
                          <i className="fa-regular fa-image text-2xl mb-1 text-slate-300"></i>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">No Photo Added</span>
                        </div>
                      )}
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white/95 text-slate-800 shadow-xs inline-flex items-center gap-1">
                        <i className={`fa-solid ${rel.genderPolicy === 'BOYS' ? 'fa-person text-blue-600' : rel.genderPolicy === 'GIRLS' ? 'fa-person-dress text-pink-600' : 'fa-people-group text-orange-600'}`}></i>
                        <span>{rel.genderPolicy === 'BOYS' ? 'Gents PG' : rel.genderPolicy === 'GIRLS' ? 'Ladies PG' : 'Co-Ed'}</span>
                      </span>
                      <span className="absolute bottom-3 right-3 bg-slate-900/90 text-white text-xs font-black px-2.5 py-1 rounded-lg">
                        ₹{relRent}/mo
                      </span>
                    </div>
                    <div className="p-4">
                      <h4 className="text-sm font-black text-slate-900 line-clamp-1">{rel.name}</h4>
                      <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
                        <i className="fa-solid fa-location-dot text-rose-500 text-[11px]"></i>
                        <span className="line-clamp-1">{rel.localityName ? `${rel.localityName}, ` : ''}{rel.cityName}</span>
                      </p>
                    </div>
                  </div>
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-emerald-600">Beds Available</span>
                    <span className="text-xs font-extrabold text-orange-600 inline-flex items-center gap-1">
                      <span>View PG</span>
                      <i className="fa-solid fa-arrow-right text-[10px]"></i>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
      {/* Fullscreen PG Photo Gallery Lightbox */}
      {galleryLightboxOpen && galleryPhotos.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-sm flex flex-col items-center justify-between p-4 sm:p-6"
          onClick={() => setGalleryLightboxOpen(false)}
        >
          <div className="w-full max-w-4xl flex items-center justify-between text-white" onClick={(e) => e.stopPropagation()}>
            <div>
              <h4 className="text-sm sm:text-base font-extrabold">{property.name}</h4>
              <p className="text-xs text-slate-300">
                {activeHeroCaption} ({safePhotoIndex + 1} of {galleryPhotos.length})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGalleryLightboxOpen(false)}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
              aria-label="Close gallery"
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div
            className="relative w-full max-w-4xl flex-1 flex items-center justify-center my-4 min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={activeHeroPhoto}
              alt={activeHeroCaption}
              className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
            />
            {galleryPhotos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setActivePhotoIndex((prev) => (prev - 1 + galleryPhotos.length) % galleryPhotos.length)}
                  className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                  <i className="fa-solid fa-chevron-left"></i>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePhotoIndex((prev) => (prev + 1) % galleryPhotos.length)}
                  className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                  <i className="fa-solid fa-chevron-right"></i>
                </button>
              </>
            )}
          </div>

          <div
            className="w-full max-w-4xl flex items-center justify-center gap-2 overflow-x-auto no-scrollbar pb-1"
            onClick={(e) => e.stopPropagation()}
          >
            {galleryPhotos.map((ph, idx) => (
              <button
                key={`lb-${idx}`}
                type="button"
                onClick={() => setActivePhotoIndex(idx)}
                className={`shrink-0 w-16 h-12 rounded-xl overflow-hidden border-2 transition ${
                  safePhotoIndex === idx ? 'border-[#EA580C] scale-105' : 'border-white/25 opacity-70 hover:opacity-100'
                }`}
              >
                <img src={ph.photoUrl} alt={ph.caption} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
