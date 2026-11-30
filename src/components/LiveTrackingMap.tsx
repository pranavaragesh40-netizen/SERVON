import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  Clock,
  Crosshair,
  Expand,
  LocateFixed,
  Maximize2,
  Navigation,
  Phone,
  Play,
  Radio,
  ShieldCheck,
  Square,
  Star,
  UserRound,
} from 'lucide-react';
import { useServeon } from '../context/ServeonContext';
import { DIGIFEST_DEMO_ROUTE_COORDS } from '../data/digifestDemoData';
import type { BookingRecord } from '../types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const ACTIVE_TRACKING_STATUSES = new Set(['assigned', 'on_the_way', 'arrived', 'started']);

const STAGE_LABEL: Record<string, string> = {
  received: 'Booking Confirmed',
  assigned: 'Technician Assigned',
  on_the_way: 'Technician Travelling',
  arrived: 'Technician Arrived',
  started: 'Service in Progress',
  completed: 'Service Completed',
  cancelled: 'Cancelled',
};

interface LatLngLiteral {
  lat: number;
  lng: number;
}

interface RouteSummary {
  distanceText: string;
  durationText: string;
  updatedAtLabel: string;
}

function haversineKm(a: LatLngLiteral, b: LatLngLiteral): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const x = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

interface RouteOverlayProps {
  origin: LatLngLiteral;
  destination: LatLngLiteral | string;
  refreshTick: number;
  onRouteComputed: (summary: RouteSummary | null, errorMsg?: string) => void;
}

interface PolylineHandle {
  setOptions: (opts: {
    strokeColor?: string;
    strokeWeight?: number;
    strokeOpacity?: number;
  }) => void;
  setMap: (m: unknown) => void;
}

const RouteOverlay: React.FC<RouteOverlayProps> = ({
  origin,
  destination,
  refreshTick,
  onRouteComputed,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<PolylineHandle[]>([]);

  useEffect(() => {
    if (!routesLib || !map || !origin || !destination) return;

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const baseRequest = {
      origin,
      destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    const runCompute = async (withTraffic: boolean) => {
      const req = withTraffic
        ? {
            ...baseRequest,
            routingPreference: 'TRAFFIC_AWARE',
          }
        : baseRequest;

      const RouteClass = routesLib.Route as unknown as {
        computeRoutes?: (r: typeof req) => Promise<{ routes?: unknown[] }>;
        new (): { computeRoutes: (r: typeof req) => Promise<{ routes?: unknown[] }> };
      };

      if (typeof RouteClass.computeRoutes === 'function') {
        return RouteClass.computeRoutes(req);
      }
      return new RouteClass().computeRoutes(req);
    };

    const handleResult = ({ routes }: { routes?: unknown[] }) => {
      if (cancelled) return;
      const primaryRoute = routes?.[0] as
        | {
            distanceMeters?: number;
            durationMillis?: number;
            viewport?: unknown;
            createPolylines?: () => PolylineHandle[];
          }
        | undefined;

      if (!primaryRoute) {
        onRouteComputed(null, 'Unable to compute driving route yet.');
        return;
      }

      if (typeof primaryRoute.createPolylines === 'function') {
        const created = primaryRoute.createPolylines();
        created.forEach((poly) => {
          poly.setOptions({
            strokeColor: '#0284c7',
            strokeWeight: 6,
            strokeOpacity: 0.92,
          });
          poly.setMap(map);
        });
        polylinesRef.current = created;
      }

      const meters = primaryRoute.distanceMeters ?? 0;
      const mins = Math.max(1, Math.round((primaryRoute.durationMillis ?? 0) / 60000));
      onRouteComputed({
        distanceText: meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`,
        durationText: `${mins} min${mins === 1 ? '' : 's'}`,
        updatedAtLabel: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
    };

    const isQuotaError = (err: unknown): boolean => {
      const msg = String((err as { message?: unknown })?.message ?? err ?? '');
      const status = String((err as { status?: unknown; code?: unknown })?.status ?? '');
      return (
        status === 'RESOURCE_EXHAUSTED' ||
        status === 'OVER_QUERY_LIMIT' ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('OVER_QUERY_LIMIT') ||
        msg.includes('QuotaExceeded') ||
        msg.includes('429')
      );
    };

    runCompute(true)
      .then(handleResult)
      .catch((firstErr: unknown) => {
        if (isQuotaError(firstErr)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        return runCompute(false)
          .then(handleResult)
          .catch((secondErr: unknown) => {
            if (isQuotaError(secondErr)) {
              window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            }
            if (!cancelled) {
              onRouteComputed(null, 'Route ETA awaiting precise address/GPS signal.');
            }
          });
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [routesLib, map, origin, destination, refreshTick, onRouteComputed]);

  return null;
};

interface AddressGeocoderEffectProps {
  addressString: string;
  skip: boolean;
  onResolved: (coords: LatLngLiteral | null) => void;
}

const AddressGeocoderEffect: React.FC<AddressGeocoderEffectProps> = ({
  addressString,
  skip,
  onResolved,
}) => {
  useEffect(() => {
    if (skip || !addressString.trim()) return;
    const controller = new AbortController();

    fetch(`/api/geocode?address=${encodeURIComponent(addressString)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as {
          location?: LatLngLiteral | null;
          quotaExceeded?: boolean;
        } | null;

        if (res.status === 429 || data?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          onResolved(null);
          return;
        }

        if (
          data?.location &&
          typeof data.location.lat === 'number' &&
          typeof data.location.lng === 'number'
        ) {
          onResolved({
            lat: Number(data.location.lat.toFixed(6)),
            lng: Number(data.location.lng.toFixed(6)),
          });
        } else {
          onResolved(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          onResolved(null);
        }
      });

    return () => {
      controller.abort();
    };
  }, [addressString, skip, onResolved]);

  return null;
};

interface MapCameraControlsProps {
  techPos: LatLngLiteral | null;
  custPos: LatLngLiteral | null;
  recenterSignal: number;
  fitSignal: number;
  autoFitBoth: boolean;
  onUserManualInteract: () => void;
}

const MapCameraControls: React.FC<MapCameraControlsProps> = ({
  techPos,
  custPos,
  recenterSignal,
  fitSignal,
  autoFitBoth,
  onUserManualInteract,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    const mapAny = map as unknown as {
      addListener?: (event: string, fn: () => void) => { remove: () => void };
    };
    if (typeof mapAny.addListener !== 'function') return;
    const l1 = mapAny.addListener('dragstart', onUserManualInteract);
    return () => {
      l1?.remove?.();
    };
  }, [map, onUserManualInteract]);

  const fitBothMarkersDynamic = useCallback(() => {
    if (!map) return;
    if (techPos && custPos) {
      const spanLat = Math.abs(techPos.lat - custPos.lat);
      const spanLng = Math.abs(techPos.lng - custPos.lng);
      const maxSpan = Math.max(spanLat, spanLng);
      const pad = Math.max(0.0018, Math.min(0.05, maxSpan * 0.3));
      const boundsLiteral = {
        north: Math.max(techPos.lat, custPos.lat) + pad,
        south: Math.min(techPos.lat, custPos.lat) - pad,
        east: Math.max(techPos.lng, custPos.lng) + pad,
        west: Math.min(techPos.lng, custPos.lng) - pad,
      };
      (
        map as unknown as {
          fitBounds: (b: typeof boundsLiteral, padding?: number | { top: number; right: number; bottom: number; left: number }) => void;
          getZoom?: () => number | undefined;
          setZoom: (z: number) => void;
        }
      ).fitBounds(boundsLiteral, { top: 48, right: 48, bottom: 48, left: 48 });

      window.setTimeout(() => {
        const currentZoom = (map as unknown as { getZoom?: () => number | undefined }).getZoom?.();
        if (typeof currentZoom === 'number' && currentZoom > 16) {
          map.setZoom(16);
        }
      }, 180);
    } else if (techPos || custPos) {
      map.panTo((techPos || custPos)!);
      map.setZoom(14);
    }
  }, [map, techPos, custPos]);

  // Continuous dynamic zoom when coordinates move and autoFitBoth is enabled
  useEffect(() => {
    if (!map || !autoFitBoth) return;
    fitBothMarkersDynamic();
  }, [map, autoFitBoth, fitBothMarkersDynamic]);

  useEffect(() => {
    if (!map || recenterSignal === 0) return;
    const target = techPos || custPos;
    if (!target) return;
    map.panTo(target);
    map.setZoom(15);
  }, [map, techPos, custPos, recenterSignal]);

  useEffect(() => {
    if (!map || fitSignal === 0) return;
    fitBothMarkersDynamic();
  }, [map, fitSignal, fitBothMarkersDynamic]);

  return null;
};

interface MarkerWithWindowProps {
  position: LatLngLiteral;
  title: string;
  subtitle: string;
  background: string;
  borderColor: string;
  glyphColor: string;
  glyphText: string;
}

const MarkerWithWindow: React.FC<MarkerWithWindowProps> = ({
  position,
  title,
  subtitle,
  background,
  borderColor,
  glyphColor,
  glyphText,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={title}
        onClick={() => setOpen((v) => !v)}
      >
        <Pin
          background={background}
          borderColor={borderColor}
          glyphColor={glyphColor}
          scale={1.25}
        >
          <span className="text-[11px] font-bold">{glyphText}</span>
        </Pin>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)} maxWidth={230}>
          <div className="text-slate-900 p-0.5">
            <p className="font-bold text-xs">{title}</p>
            <p className="text-[11px] text-slate-600 mt-0.5">{subtitle}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface LiveTrackingMapProps {
  booking: BookingRecord;
  defaultFullScreen?: boolean;
  onFullScreenClose?: () => void;
}

export const LiveTrackingMap: React.FC<LiveTrackingMapProps> = ({
  booking,
  defaultFullScreen = false,
  onFullScreenClose,
}) => {
  const {
    user,
    isAdmin,
    services,
    profile,
    adminUpdateBooking,
    technicianUpdateJob,
    updateCustomerBookingMeta,
    showToast,
    playTap,
  } = useServeon();

  const [fullScreenOpen, setFullScreenOpen] = useState(defaultFullScreen);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeNote, setRouteNote] = useState('');
  const [geocodedHome, setGeocodedHome] = useState<LatLngLiteral | null>(null);
  const [sharingCustPin, setSharingCustPin] = useState(false);
  const [techGpsActive, setTechGpsActive] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [fitSignal, setFitSignal] = useState(0);
  const [autoFitBoth, setAutoFitBoth] = useState(true);
  const [routeRefreshTick, setRouteRefreshTick] = useState(0);
  const [demoSimActive, setDemoSimActive] = useState(false);
  const [demoStepIdx, setDemoStepIdx] = useState(0);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    setFullScreenOpen(defaultFullScreen);
  }, [defaultFullScreen]);

  const isAssignedTech = Boolean(
    user?.emailVerified &&
      user.email &&
      booking.assignedTechnicianEmail &&
      user.email.toLowerCase() === booking.assignedTechnicianEmail.toLowerCase()
  );
  const canBroadcastGps = (isAdmin || isAssignedTech) && !booking.isDemoPreview;

  const isBookingActive = ACTIVE_TRACKING_STATUSES.has(booking.status);

  // Demo simulation coordinates ONLY when explicitly started on isDemoPreview bookings
  useEffect(() => {
    if (!booking.isDemoPreview || !demoSimActive) return;
    const timer = window.setInterval(() => {
      setDemoStepIdx((prev) => (prev + 1) % DIGIFEST_DEMO_ROUTE_COORDS.route.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [booking.isDemoPreview, demoSimActive]);

  const demoSimulatedPos = useMemo(
    () =>
      booking.isDemoPreview && demoSimActive
        ? DIGIFEST_DEMO_ROUTE_COORDS.route[demoStepIdx]
        : null,
    [booking.isDemoPreview, demoSimActive, demoStepIdx]
  );

  const hasTechCoords = Boolean(
    demoSimulatedPos ||
      (typeof booking.technicianLat === 'number' &&
        typeof booking.technicianLng === 'number' &&
        (booking.locationSharingActive || booking.isDemoPreview))
  );
  const hasExplicitCustCoords =
    typeof booking.customerLat === 'number' && typeof booking.customerLng === 'number';

  const techPos: LatLngLiteral | null = useMemo(() => {
    if (demoSimulatedPos) return demoSimulatedPos;
    if (
      typeof booking.technicianLat === 'number' &&
      typeof booking.technicianLng === 'number' &&
      (booking.locationSharingActive || booking.isDemoPreview)
    ) {
      return { lat: booking.technicianLat, lng: booking.technicianLng };
    }
    return null;
  }, [demoSimulatedPos, booking.technicianLat, booking.technicianLng, booking.locationSharingActive, booking.isDemoPreview]);

  const custPos: LatLngLiteral | null = useMemo(() => {
    if (hasExplicitCustCoords) {
      return { lat: booking.customerLat!, lng: booking.customerLng! };
    }
    return geocodedHome;
  }, [hasExplicitCustCoords, booking.customerLat, booking.customerLng, geocodedHome]);

  const directDistanceKm = useMemo(() => {
    if (!techPos || !custPos) return null;
    return haversineKm(techPos, custPos);
  }, [techPos, custPos]);

  const savedAddressString = useMemo(
    () =>
      [booking.addressLine, booking.city, booking.district, booking.state, booking.pincode, 'India']
        .filter(Boolean)
        .join(', '),
    [
      booking.addressLine,
      booking.city,
      booking.district,
      booking.state,
      booking.pincode,
    ]
  );

  const destinationValue = useMemo(() => {
    if (custPos) return custPos;
    return savedAddressString;
  }, [custPos, savedAddressString]);

  const matchedService = useMemo(
    () => services.find((s) => s.id === booking.serviceId),
    [services, booking.serviceId]
  );

  const specialistRating = useMemo(() => {
    if (booking.rating && booking.rating > 0) return booking.rating.toFixed(1);
    if (matchedService?.rating) return matchedService.rating.toFixed(1);
    return '4.9';
  }, [booking.rating, matchedService]);

  const handleRouteComputed = useCallback(
    (summary: RouteSummary | null, errMsg?: string) => {
      setRouteSummary(summary);
      setRouteNote(errMsg || '');
    },
    []
  );

  useEffect(() => {
    if (!hasTechCoords || !isBookingActive) return;
    const timer = window.setInterval(() => {
      setRouteRefreshTick((n) => n + 1);
    }, 45000);
    return () => window.clearInterval(timer);
  }, [hasTechCoords, isBookingActive]);

  useEffect(() => {
    if (!isBookingActive && watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
      setTechGpsActive(false);
    }
    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isBookingActive]);

  const pushTechCoords = useCallback(
    (patch: {
      technicianLat?: number;
      technicianLng?: number;
      locationSharingActive: boolean;
      locationUpdatedAt: string;
    }) => {
      if (isAdmin) {
        void adminUpdateBooking(booking.id, patch);
      } else if (isAssignedTech) {
        void technicianUpdateJob(booking.id, patch);
      }
    },
    [isAdmin, isAssignedTech, adminUpdateBooking, technicianUpdateJob, booking.id]
  );

  const handleToggleTechnicianGps = () => {
    playTap();
    if (!canBroadcastGps) return;

    if (techGpsActive || watchIdRef.current !== null) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setTechGpsActive(false);
      pushTechCoords({
        locationSharingActive: false,
        locationUpdatedAt: new Date().toISOString(),
      });
      showToast('Technician live GPS sharing stopped.');
      return;
    }

    if (!isBookingActive) {
      showToast('Live GPS sharing is only permitted during active assigned bookings.');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Browser geolocation is unavailable on this device.');
      return;
    }

    setTechGpsActive(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        pushTechCoords({
          technicianLat: Number(pos.coords.latitude.toFixed(6)),
          technicianLng: Number(pos.coords.longitude.toFixed(6)),
          locationSharingActive: true,
          locationUpdatedAt: new Date().toISOString(),
        });
      },
      (err) => {
        setTechGpsActive(false);
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        showToast(
          err.code === err.PERMISSION_DENIED
            ? 'GPS permission denied. Enable browser location permission to share technician location.'
            : 'Unable to acquire live GPS signal.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  };

  const handleShareCustomerPin = () => {
    playTap();
    if (!user || booking.isDemoPreview) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('Geolocation is not supported on this device.');
      return;
    }
    setSharingCustPin(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await updateCustomerBookingMeta(booking.id, {
            customerLat: Number(pos.coords.latitude.toFixed(6)),
            customerLng: Number(pos.coords.longitude.toFixed(6)),
          });
          showToast('Your service GPS pin has been updated for accurate routing.');
        } finally {
          setSharingCustPin(false);
        }
      },
      (err) => {
        setSharingCustPin(false);
        showToast(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission declined.'
            : 'Could not read GPS coordinates.'
        );
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const mapCenter = useMemo(() => {
    if (techPos) return techPos;
    if (custPos) return custPos;
    return { lat: 12.9716, lng: 77.5946 };
  }, [techPos, custPos]);

  const mapColorScheme = profile.theme === 'dark' ? 'DARK' : 'LIGHT';

  if (!isBookingActive && !booking.isDemoPreview) {
    return (
      <div className="rounded-2xl bg-white/45 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 text-xs flex items-center gap-3 text-slate-600 dark:text-slate-300">
        <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span>
          Live technician location sharing automatically turns off once a booking is{' '}
          <strong className="capitalize">{booking.status}</strong> to protect privacy.
        </span>
      </div>
    );
  }

  const renderInteractiveMapCanvas = (heightClass: string) => {
    if (!MAPS_API_KEY) {
      return (
        <div className="rounded-2xl bg-slate-900/5 dark:bg-white/5 border border-black/10 dark:border-white/10 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
          <p className="font-semibold">
            Google Maps interactive map awaits `VITE_GOOGLE_MAPS_API_KEY` environment configuration.
          </p>
          {techPos && (
            <p className="font-mono-num">
              Technician Coordinates: {techPos.lat.toFixed(5)}, {techPos.lng.toFixed(5)}
            </p>
          )}
          {custPos && (
            <p className="font-mono-num">
              Customer Address Coordinates: {custPos.lat.toFixed(5)}, {custPos.lng.toFixed(5)}
            </p>
          )}
          {directDistanceKm !== null && (
            <p className="font-mono-num text-sky-600 dark:text-sky-400">
              Dynamic Distance: {directDistanceKm.toFixed(2)} km
            </p>
          )}
        </div>
      );
    }

    return (
      <div
        className={`relative ${heightClass} w-full rounded-2xl overflow-hidden border border-black/10 dark:border-white/15`}
      >
        <APIProvider apiKey={MAPS_API_KEY} libraries={['marker', 'routes']} language="en" region="IN">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            colorScheme={mapColorScheme}
            defaultCenter={mapCenter}
            defaultZoom={techPos || custPos ? 14 : 11}
            gestureHandling="greedy"
            zoomControl={true}
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <AddressGeocoderEffect
              addressString={savedAddressString}
              skip={hasExplicitCustCoords}
              onResolved={setGeocodedHome}
            />
            <MapCameraControls
              techPos={techPos}
              custPos={custPos}
              recenterSignal={recenterSignal}
              fitSignal={fitSignal}
              autoFitBoth={autoFitBoth}
              onUserManualInteract={() => setAutoFitBoth(false)}
            />
            {techPos && (
              <MarkerWithWindow
                position={techPos}
                title={booking.technicianName || 'Assigned Technician'}
                subtitle={
                  booking.isDemoPreview
                    ? 'DEMO SIMULATION — NOT REAL GPS'
                    : `Live technician GPS${
                        booking.locationUpdatedAt
                          ? ` · ${new Date(booking.locationUpdatedAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : ''
                      }`
                }
                background="#0284c7"
                borderColor="#0369a1"
                glyphColor="#ffffff"
                glyphText="T"
              />
            )}
            {custPos && (
              <MarkerWithWindow
                position={custPos}
                title={`Customer Home (${booking.addressLabel})`}
                subtitle={`${booking.addressLine}, ${booking.pincode}`}
                background="#10b981"
                borderColor="#047857"
                glyphColor="#ffffff"
                glyphText="H"
              />
            )}
            {techPos && (
              <RouteOverlay
                origin={techPos}
                destination={destinationValue}
                refreshTick={routeRefreshTick}
                onRouteComputed={handleRouteComputed}
              />
            )}
          </GoogleMap>
        </APIProvider>

        {/* Floating Map Controls: Auto-Zoom Dual-Marker, Recenter & Fit */}
        <div className="absolute top-3 right-3 z-10 flex flex-col gap-2 items-end">
          <button
            type="button"
            onClick={() => {
              playTap();
              const next = !autoFitBoth;
              setAutoFitBoth(next);
              if (next) setFitSignal((n) => n + 1);
            }}
            className={`min-h-[36px] px-3 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 shadow-lg transition-colors ${
              autoFitBoth
                ? 'bg-sky-600 text-white'
                : 'liquid-glass-strong text-slate-700 dark:text-slate-200'
            }`}
            title="Keep both technician and customer visible automatically"
          >
            <Expand className="w-3.5 h-3.5" />
            Auto-Zoom: {autoFitBoth ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => {
              playTap();
              if (!techPos && !custPos) {
                showToast('Awaiting technician GPS or home coordinates.');
                return;
              }
              setAutoFitBoth(false);
              setRecenterSignal((n) => n + 1);
            }}
            className="min-h-[36px] px-3 rounded-xl liquid-glass-strong text-[11px] font-semibold flex items-center gap-1.5 shadow-lg hover:bg-white/95 dark:hover:bg-slate-800/95"
            title="Recenter on Technician"
          >
            <Crosshair className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            {techPos ? 'Recenter Tech' : 'Center Home'}
          </button>

          {techPos && custPos && (
            <button
              type="button"
              onClick={() => {
                playTap();
                setAutoFitBoth(true);
                setFitSignal((n) => n + 1);
              }}
              className="min-h-[36px] px-3 rounded-xl liquid-glass text-[11px] font-semibold flex items-center gap-1.5 shadow-md"
              title="Fit both markers"
            >
              <Expand className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Fit Both Markers
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="rounded-3xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/15 p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                hasTechCoords
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
              }`}
            >
              <Navigation className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-display font-bold flex items-center gap-2">
                Live Technician Map &amp; Dynamic Zoom
                {booking.isDemoPreview && (
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/20 text-amber-800 dark:text-amber-200 uppercase tracking-wider">
                    DEMO SAMPLE
                  </span>
                )}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {demoSimActive && booking.isDemoPreview
                  ? 'DEMO SIMULATION — NOT REAL GPS · Dynamic auto-zoom keeping both pins framed'
                  : hasTechCoords
                  ? `Live GPS active · Auto-fit keeps both markers visible${
                      directDistanceKm !== null ? ` (${directDistanceKm.toFixed(1)} km apart)` : ''
                    }`
                  : 'Customer home pinned · Real technician GPS begins with consent once travelling'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playTap();
                setFullScreenOpen(true);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold flex items-center gap-1.5 shadow-md shadow-sky-600/20"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Full Map Screen
            </button>

            {booking.isDemoPreview && (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setDemoSimActive((v) => !v);
                  setAutoFitBoth(true);
                }}
                className={`min-h-[36px] px-3 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 text-white ${
                  demoSimActive ? 'bg-rose-600' : 'bg-indigo-600 hover:bg-indigo-500'
                }`}
              >
                {demoSimActive ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    Stop Demo Simulation
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Simulate Route (Demo Only)
                  </>
                )}
              </button>
            )}

            {!booking.isDemoPreview && user && (
              <button
                type="button"
                disabled={sharingCustPin}
                onClick={handleShareCustomerPin}
                className="min-h-[36px] px-3 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 text-[11px] font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-white/20"
              >
                <LocateFixed className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                {sharingCustPin
                  ? 'Reading GPS...'
                  : hasExplicitCustCoords
                  ? 'Update My Pin'
                  : 'Share My Home Pin'}
              </button>
            )}

            {canBroadcastGps && (
              <button
                type="button"
                onClick={handleToggleTechnicianGps}
                className={`min-h-[36px] px-3 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 text-white transition-colors ${
                  techGpsActive
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {techGpsActive ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    Stop Tech GPS
                  </>
                ) : (
                  <>
                    <Radio className="w-3.5 h-3.5" />
                    Broadcast Tech GPS
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Real ETA / Distance Strip */}
        {(routeSummary || directDistanceKm !== null) && hasTechCoords && (
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-sky-500/10 border border-sky-500/20 px-3.5 py-2.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                {booking.isDemoPreview ? 'Demo ETA (Sample)' : 'Estimated Arrival'}
              </span>
              <span className="font-mono-num font-bold text-base text-sky-700 dark:text-sky-300">
                {routeSummary?.durationText ||
                  (directDistanceKm !== null
                    ? `~${Math.max(2, Math.round(directDistanceKm * 3.5))} mins`
                    : 'Calculating...')}
              </span>
            </div>
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2.5">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                {booking.isDemoPreview ? 'Simulated Distance' : 'Route Distance'}
              </span>
              <span className="font-mono-num font-bold text-base text-emerald-700 dark:text-emerald-300">
                {routeSummary?.distanceText ||
                  (directDistanceKm !== null ? `${directDistanceKm.toFixed(1)} km` : '—')}
              </span>
            </div>
          </div>
        )}

        {!hasTechCoords && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            {booking.isDemoPreview
              ? 'Demo preview awaits your click on "Simulate Route (Demo Only)" to preview live Bengaluru movement & dynamic auto-zoom.'
              : 'Awaiting live GPS broadcast from your assigned technician. Your saved home address is pinned below; dynamic zoom & route ETA engage automatically once technician GPS starts.'}
          </div>
        )}

        {routeNote && hasTechCoords && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{routeNote}</p>
        )}

        {renderInteractiveMapCanvas('h-[300px] sm:h-[340px]')}
      </div>

      {/* Full-Screen Live Tracking Map Screen */}
      {fullScreenOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Live Technician Tracking Map Screen"
        >
          <div className="p-3 sm:p-4 z-20 flex items-center justify-between gap-2 max-w-5xl w-full mx-auto">
            <button
              type="button"
              onClick={() => {
                playTap();
                setFullScreenOpen(false);
                onFullScreenClose?.();
              }}
              className="min-h-[44px] px-3.5 rounded-2xl liquid-glass-strong flex items-center gap-2 text-xs sm:text-sm font-semibold shadow-lg"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            <div className="liquid-glass-strong rounded-2xl px-3.5 py-2 flex items-center gap-2 shadow-lg">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  booking.isDemoPreview
                    ? 'bg-amber-400 animate-pulse'
                    : hasTechCoords
                    ? 'bg-emerald-500 animate-pulse'
                    : 'bg-amber-500'
                }`}
              />
              <span className="text-[11px] sm:text-xs font-bold tracking-wide uppercase">
                {booking.isDemoPreview
                  ? 'DEMO SIMULATION'
                  : hasTechCoords
                  ? 'LIVE TRACKING'
                  : 'GPS STANDBY'}
              </span>
            </div>

            <div className="liquid-glass-strong rounded-2xl px-3.5 py-2 font-mono-num text-xs font-bold text-sky-600 dark:text-sky-300 shadow-lg">
              #{booking.id}
            </div>
          </div>

          <div className="flex-1 px-3 sm:px-4 max-w-5xl w-full mx-auto relative min-h-[55vh] flex flex-col">
            {renderInteractiveMapCanvas('flex-1 min-h-[55vh]')}
          </div>

          <div className="p-3 sm:p-4 z-20 max-w-5xl w-full mx-auto">
            <div className="liquid-glass-strong liquid-specular-card rounded-3xl p-4 sm:p-5 shadow-2xl space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-14 h-14 rounded-2xl overflow-hidden bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 border border-white/60 dark:border-white/20">
                    {booking.technicianPhotoUrl ? (
                      <img
                        src={booking.technicianPhotoUrl}
                        alt={booking.technicianName || 'Technician'}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UserRound className="w-7 h-7" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-display font-bold text-base sm:text-lg truncate">
                        {booking.technicianName || 'Technician Assignment Pending'}
                      </p>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[11px] font-bold font-mono-num">
                        <Star className="w-3 h-3 fill-current" />
                        {specialistRating}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {booking.subServiceName} · {booking.serviceName}
                    </p>
                    <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 mt-0.5">
                      Status: {STAGE_LABEL[booking.status] || booking.status.replace(/_/g, ' ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {booking.technicianPhone && (
                    <a
                      href={`tel:${booking.technicianPhone}`}
                      className="min-h-[44px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-lg shadow-emerald-600/25"
                    >
                      <Phone className="w-4 h-4" />
                      Call Technician
                    </a>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-black/5 dark:border-white/10 text-xs">
                <div className="rounded-2xl bg-sky-500/10 border border-sky-500/20 px-3.5 py-2 flex items-center justify-between sm:block">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-sky-500" />
                    Estimated Arrival
                  </span>
                  <span className="font-mono-num font-bold text-sm text-sky-700 dark:text-sky-300">
                    {routeSummary && hasTechCoords
                      ? `${routeSummary.durationText} (${routeSummary.distanceText})`
                      : hasTechCoords && directDistanceKm !== null
                      ? `~${Math.max(2, Math.round(directDistanceKm * 3.5))} mins (${directDistanceKm.toFixed(1)} km)`
                      : 'Awaiting tech GPS'}
                  </span>
                </div>

                <div className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 px-3.5 py-2 sm:col-span-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      Destination ({booking.addressLabel})
                    </span>
                    <span className="text-xs font-medium truncate block">
                      {booking.addressLine}, {booking.city} — {booking.pincode}
                    </span>
                  </div>
                  {canBroadcastGps && (
                    <button
                      type="button"
                      onClick={handleToggleTechnicianGps}
                      className={`min-h-[36px] px-3 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 text-white shrink-0 ${
                        techGpsActive ? 'bg-rose-600' : 'bg-emerald-600'
                      }`}
                    >
                      <Radio className="w-3.5 h-3.5" />
                      {techGpsActive ? 'Stop GPS' : 'Share Tech GPS'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
