package com.staynest.property.service;

import com.staynest.bed.entity.Bed;
import com.staynest.bed.entity.BedStatus;
import com.staynest.bed.repository.BedRepository;
import com.staynest.booking.repository.BookingRepository;
import com.staynest.booking.repository.InventoryHoldRepository;
import com.staynest.common.exception.ForbiddenException;
import com.staynest.common.exception.ResourceNotFoundException;
import com.staynest.common.response.PageResponse;
import com.staynest.property.dto.*;
import com.staynest.property.entity.*;
import com.staynest.property.repository.*;
import com.staynest.room.entity.Room;
import com.staynest.room.repository.RoomRepository;
import com.staynest.subscription.service.SubscriptionService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class PropertyService {

    private final PropertyRepository propertyRepository;
    private final PropertyPhotoRepository propertyPhotoRepository;
    private final CityRepository cityRepository;
    private final LocalityRepository localityRepository;
    private final ReviewRepository reviewRepository;
    private final RoomRepository roomRepository;
    private final BedRepository bedRepository;
    private final BookingRepository bookingRepository;
    private final InventoryHoldRepository inventoryHoldRepository;
    private final SubscriptionService subscriptionService;

    public PropertyService(PropertyRepository propertyRepository,
                           PropertyPhotoRepository propertyPhotoRepository,
                           CityRepository cityRepository,
                           LocalityRepository localityRepository,
                           ReviewRepository reviewRepository,
                           RoomRepository roomRepository,
                           BedRepository bedRepository,
                           BookingRepository bookingRepository,
                           InventoryHoldRepository inventoryHoldRepository,
                           SubscriptionService subscriptionService) {
        this.propertyRepository = propertyRepository;
        this.propertyPhotoRepository = propertyPhotoRepository;
        this.cityRepository = cityRepository;
        this.localityRepository = localityRepository;
        this.reviewRepository = reviewRepository;
        this.roomRepository = roomRepository;
        this.bedRepository = bedRepository;
        this.bookingRepository = bookingRepository;
        this.inventoryHoldRepository = inventoryHoldRepository;
        this.subscriptionService = subscriptionService;
    }

    // --- Public Discovery Methods ---

    @Transactional(readOnly = true)
    public List<CityResponse> getCities() {
        return cityRepository.findByActiveTrueOrderByNameAsc().stream()
                .map(c -> new CityResponse(c.getId(), c.getName(), c.getState()))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<LocalityResponse> getLocalities(UUID cityId) {
        return localityRepository.findByCityIdAndActiveTrueOrderByNameAsc(cityId).stream()
                .map(l -> new LocalityResponse(l.getId(), l.getCityId(), l.getName(), l.getPincode()))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public PageResponse<PropertySummaryResponse> searchProperties(
            UUID cityId, UUID localityId, GenderPolicy genderPolicy,
            Long minRent, Long maxRent, Boolean foodIncluded, String q, Pageable pageable) {

        String search = (q != null && !q.trim().isEmpty()) ? "%" + q.trim().toLowerCase() + "%" : null;

        Page<Property> page = propertyRepository.searchProperties(
                cityId, localityId, genderPolicy, minRent, maxRent, foodIncluded, search, pageable);

        Map<UUID, String> slugMap = buildSlugMap();
        List<PropertySummaryResponse> dtos = page.getContent().stream()
                .map(p -> mapToSummaryResponse(p, slugMap))
                .collect(Collectors.toList());

        return new PageResponse<>(dtos, page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages(), page.isLast());
    }

    @Transactional(readOnly = true)
    public PropertyDetailResponse getPublishedProperty(UUID id) {
        Property property = propertyRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Property", id));
        return mapToDetailResponse(property, buildSlugMap());
    }

    @Transactional(readOnly = true)
    public PropertyDetailResponse getPublishedPropertyByIdOrSlug(String idOrSlug) {
        Map<UUID, String> slugMap = buildSlugMap();
        Property property = resolvePropertyByIdOrSlug(idOrSlug, slugMap);
        return mapToDetailResponse(property, slugMap);
    }

    @Transactional(readOnly = true)
    public List<BedAvailabilityResponse> checkAvailabilityByIdOrSlug(String idOrSlug, LocalDate checkIn, LocalDate checkOut) {
        Property property = resolvePropertyByIdOrSlug(idOrSlug, buildSlugMap());
        return checkAvailability(property.getId(), checkIn, checkOut);
    }

    @Transactional(readOnly = true)
    public List<ReviewResponse> getReviewsByIdOrSlug(String idOrSlug) {
        Property property = resolvePropertyByIdOrSlug(idOrSlug, buildSlugMap());
        return getReviews(property.getId());
    }

    public static String toSlug(String input) {
        if (input == null) return "pg";
        String cleaned = input.trim().toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return cleaned.isEmpty() ? "pg" : cleaned;
    }

    private Map<UUID, String> buildSlugMap() {
        List<Property> allProps = new ArrayList<>(propertyRepository.findAll());
        allProps.sort(Comparator.comparing(Property::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(Property::getId));

        Map<String, Integer> nameCounts = new HashMap<>();
        for (Property p : allProps) {
            String base = toSlug(p.getName());
            nameCounts.merge(base, 1, Integer::sum);
        }

        Map<UUID, City> citiesById = cityRepository.findAll().stream()
                .collect(Collectors.toMap(City::getId, c -> c, (a, b) -> a));
        Map<UUID, Locality> localitiesById = localityRepository.findAll().stream()
                .collect(Collectors.toMap(Locality::getId, l -> l, (a, b) -> a));

        Set<String> used = new HashSet<>();
        Map<UUID, String> slugMap = new HashMap<>();
        for (Property p : allProps) {
            String base = toSlug(p.getName());
            String candidate = base;
            if (nameCounts.getOrDefault(base, 0) > 1) {
                String locName = p.getLocalityId() != null && localitiesById.get(p.getLocalityId()) != null
                        ? localitiesById.get(p.getLocalityId()).getName()
                        : null;
                String cityName = p.getCityId() != null && citiesById.get(p.getCityId()) != null
                        ? citiesById.get(p.getCityId()).getName()
                        : null;
                String area = locName != null && !locName.isBlank() ? locName : cityName;
                if (area != null && !area.isBlank()) {
                    candidate = base + "-" + toSlug(area);
                }
            }
            String unique = candidate;
            int suffix = 2;
            while (used.contains(unique)) {
                unique = candidate + "-" + suffix++;
            }
            used.add(unique);
            slugMap.put(p.getId(), unique);
        }
        return slugMap;
    }

    private Property resolvePropertyByIdOrSlug(String idOrSlug, Map<UUID, String> slugMap) {
        if (idOrSlug == null || idOrSlug.isBlank()) {
            throw new ResourceNotFoundException("Property", idOrSlug);
        }
        String trimmed = idOrSlug.trim();
        try {
            UUID uuid = UUID.fromString(trimmed);
            return propertyRepository.findById(uuid)
                    .orElseThrow(() -> new ResourceNotFoundException("Property", uuid));
        } catch (IllegalArgumentException ignored) {
            // Treat as property name slug
        }

        String normalized = toSlug(trimmed);
        for (Map.Entry<UUID, String> entry : slugMap.entrySet()) {
            if (entry.getValue().equalsIgnoreCase(trimmed) || entry.getValue().equalsIgnoreCase(normalized)) {
                return propertyRepository.findById(entry.getKey())
                        .orElseThrow(() -> new ResourceNotFoundException("Property", entry.getKey()));
            }
        }
        return propertyRepository.findAll().stream()
                .filter(p -> toSlug(p.getName()).equals(normalized))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Property", trimmed));
    }

    @Transactional(readOnly = true)
    public List<BedAvailabilityResponse> checkAvailability(UUID propertyId, LocalDate checkIn, LocalDate checkOut) {
        if (checkIn == null) checkIn = LocalDate.now();
        if (checkOut == null) checkOut = checkIn.plusMonths(1);

        LocalDate effectiveCheckIn = checkIn;
        LocalDate effectiveCheckOut = checkOut;
        Instant now = Instant.now();

        List<Room> rooms = roomRepository.findByPropertyId(propertyId);
        Map<UUID, Room> roomMap = rooms.stream().collect(Collectors.toMap(Room::getId, r -> r));

        List<Bed> beds = bedRepository.findByPropertyId(propertyId);
        List<BedAvailabilityResponse> results = new ArrayList<>();

        for (Bed bed : beds) {
            Room room = roomMap.get(bed.getRoomId());
            if (room == null || !bed.isActive()) continue;

            long overlappingBookings = bookingRepository.countOverlappingActiveBookings(bed.getId(), effectiveCheckIn, effectiveCheckOut);
            long overlappingHolds = inventoryHoldRepository.countOverlappingActiveHolds(bed.getId(), effectiveCheckIn, effectiveCheckOut, now);

            boolean isAvailable = (overlappingBookings == 0 && overlappingHolds == 0);

            results.add(new BedAvailabilityResponse(
                    bed.getId(),
                    bed.getBedLabel(),
                    room.getId(),
                    room.getRoomNumber(),
                    room.getSharingType().name(),
                    room.getRentMonthlyPaise(),
                    isAvailable,
                    effectiveCheckIn,
                    effectiveCheckOut
            ));
        }

        return results;
    }

    @Transactional(readOnly = true)
    public List<ReviewResponse> getReviews(UUID propertyId) {
        return reviewRepository.findByPropertyIdAndPublishedTrueOrderByCreatedAtDesc(propertyId).stream()
                .map(ReviewResponse::from)
                .collect(Collectors.toList());
    }

    // --- Owner Property Management Methods ---

    @Transactional
    public PropertyDetailResponse createDraftProperty(UUID ownerId, CreatePropertyRequest request) {
        int existingCount = propertyRepository.findByOwnerId(ownerId).size();
        var sub = subscriptionService.getCurrentSubscription(ownerId);
        int maxAllowed = sub.isHasFullAccess() ? Math.max(1, sub.getMaxProperties()) : 1;
        if (existingCount >= maxAllowed) {
            throw new ForbiddenException(
                    "Your current plan (" + (sub.getPlanName() != null ? sub.getPlanName() : "StayNests Pro") + ") allows up to "
                            + maxAllowed + " properties. Upgrade to the ₹399/mo Unlimited Properties plan to add more."
            );
        }

        UUID cityId = request.getCityId();
        if (cityId == null || !cityRepository.existsById(cityId)) {
            // Fallback to first existing city if available
            cityId = cityRepository.findAll().stream()
                    .map(City::getId)
                    .findFirst()
                    .orElseThrow(() -> new ResourceNotFoundException("No active cities found. Please seed cities first."));
        }

        UUID localityId = request.getLocalityId();
        if (localityId != null && !localityRepository.existsById(localityId)) {
            localityId = localityRepository.findByCityIdAndActiveTrueOrderByNameAsc(cityId).stream()
                    .map(Locality::getId)
                    .findFirst()
                    .orElse(null);
        }

        Property property = new Property();
        property.setOwnerId(ownerId);
        property.setName(request.getName().trim());
        property.setPropertyType(request.getPropertyType());
        property.setGenderPolicy(request.getGenderPolicy());
        property.setDescription(request.getDescription());
        property.setCityId(cityId);
        property.setLocalityId(localityId);
        property.setAddressLine(request.getAddressLine());
        property.setPincode(request.getPincode());
        property.setLatitude(request.getLatitude());
        property.setLongitude(request.getLongitude());
        property.setStartingPricePaise(request.getStartingPricePaise());
        property.setNoticePeriodDays(request.getNoticePeriodDays());
        property.setDepositMonths(request.getDepositMonths());
        property.setFoodIncluded(request.isFoodIncluded());
        property.setPayAtPropertyAllowed(request.isPayAtPropertyAllowed());
        property.setRules(request.getRules());
        property.setCancellationPolicy(request.getCancellationPolicy());
        if (request.getAmenities() != null) {
            property.setAmenities(request.getAmenities());
        }
        property.setApprovalStatus(ApprovalStatus.APPROVED);
        property.setPublished(true);
        property.setPublishedAt(Instant.now());

        property = propertyRepository.save(property);

        // Persist initial floors, rooms & beds from Add Property wizard in the same transaction
        if (request.getFloors() != null && !request.getFloors().isEmpty()) {
            for (CreatePropertyRequest.FloorInput fl : request.getFloors()) {
                int floorNum = fl.getFloorNumber() != null ? fl.getFloorNumber() : 1;
                if (fl.getRooms() == null) continue;
                for (CreatePropertyRequest.RoomInput rm : fl.getRooms()) {
                    if (rm.getRoomNumber() == null || rm.getRoomNumber().isBlank()) continue;
                    int bedCount = (rm.getBeds() != null && !rm.getBeds().isEmpty())
                            ? rm.getBeds().size()
                            : (rm.getCapacity() != null && rm.getCapacity() > 0 ? rm.getCapacity() : 1);

                    com.staynest.room.entity.SharingType sharing = com.staynest.room.entity.SharingType.DOUBLE;
                    if (bedCount == 1) sharing = com.staynest.room.entity.SharingType.SINGLE;
                    else if (bedCount == 2) sharing = com.staynest.room.entity.SharingType.DOUBLE;
                    else if (bedCount == 3) sharing = com.staynest.room.entity.SharingType.TRIPLE;
                    else if (bedCount >= 4) sharing = com.staynest.room.entity.SharingType.FOUR_PLUS;

                    long rentPaise = rm.getRentMonthlyPaise() != null
                            ? rm.getRentMonthlyPaise()
                            : (rm.getRentRupees() != null ? rm.getRentRupees() * 100L : 850000L);
                    long depPaise = rm.getDepositPaise() != null
                            ? rm.getDepositPaise()
                            : (rm.getDepositRupees() != null ? rm.getDepositRupees() * 100L : rentPaise);

                    Room room = new Room();
                    room.setPropertyId(property.getId());
                    room.setFloorNumber(floorNum);
                    room.setRoomNumber(rm.getRoomNumber().trim());
                    room.setSharingType(sharing);
                    room.setCapacity(bedCount);
                    room.setRentMonthlyPaise(rentPaise);
                    room.setDepositPaise(depPaise);
                    room = roomRepository.save(room);

                    if (rm.getBeds() != null && !rm.getBeds().isEmpty()) {
                        for (int i = 0; i < rm.getBeds().size(); i++) {
                            String label = rm.getBeds().get(i).getBedLabel();
                            if (label == null || label.isBlank()) label = "Bed " + (i + 1);
                            bedRepository.save(new Bed(room.getId(), property.getId(), label.trim()));
                        }
                    } else {
                        for (int i = 1; i <= bedCount; i++) {
                            bedRepository.save(new Bed(room.getId(), property.getId(), "Bed " + i));
                        }
                    }
                }
            }
        }

        return mapToDetailResponse(property);
    }

    @Transactional(readOnly = true)
    public PageResponse<PropertySummaryResponse> listOwnerProperties(UUID ownerId, Pageable pageable) {
        Page<Property> page = propertyRepository.findByOwnerId(ownerId, pageable);
        List<PropertySummaryResponse> dtos = page.getContent().stream()
                .map(this::mapToSummaryResponse)
                .collect(Collectors.toList());
        return new PageResponse<>(dtos, page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages(), page.isLast());
    }

    @Transactional(readOnly = true)
    public PropertyDetailResponse getOwnerProperty(UUID ownerId, UUID propertyId) {
        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResourceNotFoundException("Property", propertyId));

        if (!property.getOwnerId().equals(ownerId)) {
            throw new ForbiddenException("You do not have access to this property");
        }
        return mapToDetailResponse(property);
    }

    @Transactional
    public PropertyDetailResponse updateOwnerProperty(UUID ownerId, UUID propertyId, UpdatePropertyRequest request) {
        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResourceNotFoundException("Property", propertyId));

        if (!property.getOwnerId().equals(ownerId)) {
            throw new ForbiddenException("You do not have permission to modify this property");
        }

        if (request.getName() != null) property.setName(request.getName().trim());
        if (request.getPropertyType() != null) property.setPropertyType(request.getPropertyType());
        if (request.getGenderPolicy() != null) property.setGenderPolicy(request.getGenderPolicy());
        if (request.getDescription() != null) property.setDescription(request.getDescription());
        if (request.getCityId() != null) property.setCityId(request.getCityId());
        if (request.getLocalityId() != null) property.setLocalityId(request.getLocalityId());
        if (request.getAddressLine() != null) property.setAddressLine(request.getAddressLine());
        if (request.getPincode() != null) property.setPincode(request.getPincode());
        if (request.getLatitude() != null) property.setLatitude(request.getLatitude());
        if (request.getLongitude() != null) property.setLongitude(request.getLongitude());
        if (request.getStartingPricePaise() != null) property.setStartingPricePaise(request.getStartingPricePaise());
        if (request.getNoticePeriodDays() != null) property.setNoticePeriodDays(request.getNoticePeriodDays());
        if (request.getDepositMonths() != null) property.setDepositMonths(request.getDepositMonths());
        if (request.getFoodIncluded() != null) property.setFoodIncluded(request.getFoodIncluded());
        if (request.getPayAtPropertyAllowed() != null) property.setPayAtPropertyAllowed(request.getPayAtPropertyAllowed());
        if (request.getRules() != null) property.setRules(request.getRules());
        if (request.getCancellationPolicy() != null) property.setCancellationPolicy(request.getCancellationPolicy());
        if (request.getAmenities() != null) property.setAmenities(request.getAmenities());

        property = propertyRepository.save(property);

        return mapToDetailResponse(property);
    }

    @Transactional
    public PropertyDetailResponse submitForApproval(UUID ownerId, UUID propertyId) {
        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResourceNotFoundException("Property", propertyId));

        if (!property.getOwnerId().equals(ownerId)) {
            throw new ForbiddenException("You do not have permission to submit this property");
        }

        property.setApprovalStatus(ApprovalStatus.SUBMITTED);
        property = propertyRepository.save(property);

        return mapToDetailResponse(property);
    }

    private Property requireOwnedProperty(UUID ownerId, UUID propertyId) {
        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResourceNotFoundException("Property", propertyId));
        if (!property.getOwnerId().equals(ownerId)) {
            throw new ForbiddenException("You do not have access to this property");
        }
        return property;
    }

    @Transactional(readOnly = true)
    public List<PropertyPhotoResponse> getOwnerPhotos(UUID ownerId, UUID propertyId) {
        requireOwnedProperty(ownerId, propertyId);
        return propertyPhotoRepository.findByPropertyIdOrderByDisplayOrderAsc(propertyId).stream()
                .map(PropertyPhotoResponse::from)
                .collect(Collectors.toList());
    }

    @Transactional
    public PropertyPhotoResponse addPhoto(UUID ownerId, UUID propertyId, PhotoUploadRequest request) {
        requireOwnedProperty(ownerId, propertyId);

        List<PropertyPhoto> existing = propertyPhotoRepository.findByPropertyIdOrderByDisplayOrderAsc(propertyId);
        boolean hasExistingPrimary = existing.stream().anyMatch(PropertyPhoto::isPrimary);
        boolean shouldBePrimary = request.isPrimary() || !hasExistingPrimary;

        if (request.isPrimary()) {
            for (PropertyPhoto ep : existing) {
                if (ep.isPrimary()) {
                    ep.setPrimary(false);
                    propertyPhotoRepository.save(ep);
                }
            }
        }

        PropertyPhoto photo = new PropertyPhoto(propertyId, request.getPhotoUrl(), request.getCaption(), shouldBePrimary);
        int order = (!request.isPrimary() && request.getDisplayOrder() <= 0 && !existing.isEmpty())
                ? existing.size()
                : request.getDisplayOrder();
        photo.setDisplayOrder(order);
        photo = propertyPhotoRepository.save(photo);
        return PropertyPhotoResponse.from(photo);
    }

    @Transactional
    public List<PropertyPhotoResponse> setPrimaryPhoto(UUID ownerId, UUID propertyId, UUID photoId) {
        requireOwnedProperty(ownerId, propertyId);
        List<PropertyPhoto> existing = propertyPhotoRepository.findByPropertyIdOrderByDisplayOrderAsc(propertyId);
        boolean found = false;
        for (PropertyPhoto ep : existing) {
            boolean target = ep.getId().equals(photoId);
            if (target) found = true;
            if (ep.isPrimary() != target) {
                ep.setPrimary(target);
                propertyPhotoRepository.save(ep);
            }
        }
        if (!found) {
            throw new ResourceNotFoundException("PropertyPhoto", photoId);
        }
        return existing.stream().map(PropertyPhotoResponse::from).collect(Collectors.toList());
    }

    @Transactional
    public List<PropertyPhotoResponse> deletePhoto(UUID ownerId, UUID propertyId, UUID photoId) {
        requireOwnedProperty(ownerId, propertyId);
        PropertyPhoto target = propertyPhotoRepository.findById(photoId)
                .orElseThrow(() -> new ResourceNotFoundException("PropertyPhoto", photoId));
        if (!target.getPropertyId().equals(propertyId)) {
            throw new ForbiddenException("Photo does not belong to this property");
        }
        boolean wasPrimary = target.isPrimary();
        propertyPhotoRepository.delete(target);

        List<PropertyPhoto> remaining = propertyPhotoRepository.findByPropertyIdOrderByDisplayOrderAsc(propertyId);
        if (wasPrimary && !remaining.isEmpty() && remaining.stream().noneMatch(PropertyPhoto::isPrimary)) {
            PropertyPhoto nextPrimary = remaining.get(0);
            nextPrimary.setPrimary(true);
            propertyPhotoRepository.save(nextPrimary);
        }
        return remaining.stream().map(PropertyPhotoResponse::from).collect(Collectors.toList());
    }

    @Transactional
    public void setRates(UUID ownerId, UUID propertyId, RateRuleRequest request) {
        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResourceNotFoundException("Property", propertyId));

        if (!property.getOwnerId().equals(ownerId)) {
            throw new ForbiddenException("You do not have access to this property");
        }

        if (request.getRoomId() != null) {
            Room room = roomRepository.findById(request.getRoomId())
                    .orElseThrow(() -> new ResourceNotFoundException("Room", request.getRoomId()));
            if (!room.getPropertyId().equals(propertyId)) {
                throw new ForbiddenException("Room does not belong to this property");
            }
            room.setRentMonthlyPaise(request.getMonthlyRentPaise());
            if (request.getDepositPaise() != null) {
                room.setDepositPaise(request.getDepositPaise());
            }
            roomRepository.save(room);
        } else {
            property.setStartingPricePaise(request.getMonthlyRentPaise());
            propertyRepository.save(property);
        }
    }

    @Transactional
    public void updateAvailability(UUID ownerId, UUID propertyId, UpdateAvailabilityRequest request) {
        Property property = propertyRepository.findById(propertyId)
                .orElseThrow(() -> new ResourceNotFoundException("Property", propertyId));

        if (!property.getOwnerId().equals(ownerId)) {
            throw new ForbiddenException("You do not have access to this property");
        }

        Bed bed = bedRepository.findById(request.getBedId())
                .orElseThrow(() -> new ResourceNotFoundException("Bed", request.getBedId()));

        if (!bed.getPropertyId().equals(propertyId)) {
            throw new ForbiddenException("Bed does not belong to this property");
        }

        bed.setActive(request.getActive());
        bedRepository.save(bed);
    }

    // --- Helper Mappers ---

    private static boolean isWebRenderablePhotoUrl(String url) {
        if (url == null) return false;
        String trimmed = url.trim().toLowerCase(Locale.ROOT);
        if (trimmed.isEmpty()) return false;
        return !trimmed.startsWith("file:")
                && !trimmed.startsWith("content:")
                && !trimmed.startsWith("ph://")
                && !trimmed.startsWith("assets-library:");
    }

    private String resolvePrimaryPhotoUrl(List<PropertyPhoto> photos) {
        if (photos == null || photos.isEmpty()) return null;
        return photos.stream()
                .filter(PropertyPhoto::isPrimary)
                .map(PropertyPhoto::getPhotoUrl)
                .filter(PropertyService::isWebRenderablePhotoUrl)
                .findFirst()
                .or(() -> photos.stream()
                        .map(PropertyPhoto::getPhotoUrl)
                        .filter(PropertyService::isWebRenderablePhotoUrl)
                        .findFirst())
                .orElse(null);
    }

    private PropertySummaryResponse mapToSummaryResponse(Property p) {
        return mapToSummaryResponse(p, null);
    }

    private PropertySummaryResponse mapToSummaryResponse(Property p, Map<UUID, String> slugMap) {
        String cityName = cityRepository.findById(p.getCityId()).map(City::getName).orElse(null);
        String localityName = p.getLocalityId() != null ? localityRepository.findById(p.getLocalityId()).map(Locality::getName).orElse(null) : null;
        List<PropertyPhoto> photos = propertyPhotoRepository.findByPropertyIdOrderByDisplayOrderAsc(p.getId());
        String primaryPhoto = resolvePrimaryPhotoUrl(photos);
        int webPhotoCount = (int) photos.stream()
                .map(PropertyPhoto::getPhotoUrl)
                .filter(PropertyService::isWebRenderablePhotoUrl)
                .count();

        List<Bed> beds = bedRepository.findByPropertyId(p.getId());
        int totalBeds = (int) beds.stream().filter(Bed::isActive).count();
        int availableBeds = (int) beds.stream()
                .filter(b -> b.isActive() && b.getStatus() == BedStatus.AVAILABLE)
                .count();

        List<String> sharingTypes = roomRepository.findByPropertyId(p.getId()).stream()
                .map(r -> r.getSharingType().name())
                .distinct()
                .collect(Collectors.toList());

        List<Review> reviews = reviewRepository.findByPropertyIdAndPublishedTrueOrderByCreatedAtDesc(p.getId());
        int reviewCount = reviews.size();
        Double avgRating = reviewCount > 0
                ? Math.round((reviews.stream().mapToInt(Review::getRating).average().orElse(0.0)) * 10.0) / 10.0
                : null;

        String slug = slugMap != null && slugMap.containsKey(p.getId())
                ? slugMap.get(p.getId())
                : toSlug(p.getName());

        PropertySummaryResponse summary = PropertySummaryResponse.from(
                p, slug, cityName, localityName, primaryPhoto,
                availableBeds, totalBeds, sharingTypes, avgRating, reviewCount
        );
        summary.setPhotoCount(webPhotoCount);
        return summary;
    }

    private PropertyDetailResponse mapToDetailResponse(Property p) {
        return mapToDetailResponse(p, null);
    }

    private PropertyDetailResponse mapToDetailResponse(Property p, Map<UUID, String> slugMap) {
        PropertyDetailResponse res = new PropertyDetailResponse();
        res.setId(p.getId());
        res.setOwnerId(p.getOwnerId());
        res.setName(p.getName());
        res.setSlug(slugMap != null && slugMap.containsKey(p.getId()) ? slugMap.get(p.getId()) : toSlug(p.getName()));
        res.setPropertyType(p.getPropertyType());
        res.setGenderPolicy(p.getGenderPolicy());
        res.setDescription(p.getDescription());
        res.setCityId(p.getCityId());
        cityRepository.findById(p.getCityId()).ifPresent(c -> res.setCityName(c.getName()));
        res.setLocalityId(p.getLocalityId());
        if (p.getLocalityId() != null) {
            localityRepository.findById(p.getLocalityId()).ifPresent(l -> res.setLocalityName(l.getName()));
        }
        res.setAddressLine(p.getAddressLine());
        res.setPincode(p.getPincode());
        res.setLatitude(p.getLatitude());
        res.setLongitude(p.getLongitude());
        res.setApprovalStatus(p.getApprovalStatus());
        res.setPublished(p.isPublished());
        res.setStartingPricePaise(p.getStartingPricePaise());
        res.setNoticePeriodDays(p.getNoticePeriodDays());
        res.setDepositMonths(p.getDepositMonths());
        res.setFoodIncluded(p.isFoodIncluded());
        res.setPayAtPropertyAllowed(p.isPayAtPropertyAllowed());
        res.setRules(p.getRules());
        res.setCancellationPolicy(p.getCancellationPolicy());
        res.setAmenities(p.getAmenities());
        res.setPublishedAt(p.getPublishedAt());
        res.setCreatedAt(p.getCreatedAt());

        // Photos
        List<PropertyPhoto> rawPhotos = propertyPhotoRepository.findByPropertyIdOrderByDisplayOrderAsc(p.getId());
        res.setPrimaryPhotoUrl(resolvePrimaryPhotoUrl(rawPhotos));
        List<PropertyPhotoResponse> photos = rawPhotos.stream()
                .filter(ph -> isWebRenderablePhotoUrl(ph.getPhotoUrl()))
                .map(PropertyPhotoResponse::from)
                .collect(Collectors.toList());
        res.setPhotos(photos);

        // Rooms & Beds (batch fetch beds to avoid N+1 query per room)
        List<Room> rooms = roomRepository.findByPropertyId(p.getId());
        List<Bed> propertyBeds = bedRepository.findByPropertyId(p.getId());
        Map<UUID, List<Bed>> bedsByRoom = propertyBeds.stream()
                .collect(Collectors.groupingBy(Bed::getRoomId));

        List<PropertyDetailResponse.RoomDetailDto> roomDtos = new ArrayList<>();
        for (Room r : rooms) {
            PropertyDetailResponse.RoomDetailDto roomDto = new PropertyDetailResponse.RoomDetailDto();
            roomDto.setId(r.getId());
            roomDto.setRoomNumber(r.getRoomNumber());
            roomDto.setSharingType(r.getSharingType().name());
            roomDto.setCapacity(r.getCapacity());
            roomDto.setFloorNumber(r.getFloorNumber());
            roomDto.setRentMonthlyPaise(r.getRentMonthlyPaise());
            roomDto.setDepositPaise(r.getDepositPaise());
            roomDto.setStatus(r.getStatus().name());

            List<PropertyDetailResponse.BedDetailDto> bedDtos = bedsByRoom.getOrDefault(r.getId(), Collections.emptyList()).stream()
                    .map(b -> new PropertyDetailResponse.BedDetailDto(b.getId(), b.getBedLabel(), b.isActive(), b.getStatus().name()))
                    .collect(Collectors.toList());
            roomDto.setBeds(bedDtos);
            roomDtos.add(roomDto);
        }
        res.setRooms(roomDtos);

        return res;
    }
}

