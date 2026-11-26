import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { MapPin, Navigation, Trophy, Swords, User, ExternalLink, BarChart3, Compass } from 'lucide-react';
import { useApp } from '../store';
import { haversineKm } from '../utils/geo';

interface MapViewProps {
  currentUserId?: string;
  onViewStats?: (matchId: string) => void;
  onNavigate?: (view: string) => void;
}

type PinKind = 'match' | 'tournament' | 'player';

interface MapPinItem {
  id: string;
  kind: PinKind;
  title: string;
  subtitle: string;
  locationText: string;
  lat: number;
  lng: number;
  distKm: number | null;
  matchId?: string;
}

export default function MapView({ currentUserId, onViewStats, onNavigate }: MapViewProps) {
  const { state } = useApp();
  const { matches, leagues, teams, users } = state;

  const currentUser = currentUserId ? (users || []).find((u) => u.id === currentUserId) : null;
  const hasUserGps = currentUser?.lat != null && currentUser?.lng != null;

  const [filterKind, setFilterKind] = useState<'all' | PinKind>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const pins = useMemo<MapPinItem[]>(() => {
    const items: MapPinItem[] = [];

    // 1. Matches with geocoded venues
    for (const m of matches || []) {
      if (m.venueLat == null || m.venueLng == null) continue;
      const t1 = teams.find((t) => t.id === m.team1Id)?.name || 'Team 1';
      const t2 = teams.find((t) => t.id === m.team2Id)?.name || 'Team 2';
      const distKm = hasUserGps ? haversineKm(currentUser!.lat!, currentUser!.lng!, m.venueLat, m.venueLng) : null;
      items.push({
        id: `match-${m.id}`,
        kind: 'match',
        title: `${t1} vs ${t2}`,
        subtitle: m.isComplete ? (m.result || 'Completed') : m.innings.length > 0 ? 'Live Now' : `${m.date}${m.time ? ` · ${m.time}` : ''}`,
        locationText: m.venue,
        lat: m.venueLat,
        lng: m.venueLng,
        distKm,
        matchId: m.id,
      });
    }

    // 2. Tournaments with geocoded locations
    for (const l of leagues || []) {
      if (!l.isTournament || l.locationLat == null || l.locationLng == null) continue;
      const distKm = hasUserGps ? haversineKm(currentUser!.lat!, currentUser!.lng!, l.locationLat, l.locationLng) : null;
      items.push({
        id: `tour-${l.id}`,
        kind: 'tournament',
        title: l.name,
        subtitle: l.tournamentDate || (l.entryFee ? `₹${l.entryFee}/team` : 'Tournament'),
        locationText: l.location || 'Tournament Venue',
        lat: l.locationLat,
        lng: l.locationLng,
        distKm,
      });
    }

    // 3. Players / Users with GPS coordinates
    for (const u of users || []) {
      if (u.id === currentUserId || u.lat == null || u.lng == null) continue;
      const distKm = hasUserGps ? haversineKm(currentUser!.lat!, currentUser!.lng!, u.lat, u.lng) : null;
      items.push({
        id: `player-${u.id}`,
        kind: 'player',
        title: u.name,
        subtitle: 'Registered Player',
        locationText: u.location || 'Player Location',
        lat: u.lat,
        lng: u.lng,
        distKm,
      });
    }

    return items.sort((a, b) => {
      if (a.distKm != null && b.distKm != null) return a.distKm - b.distKm;
      if (a.distKm != null) return -1;
      if (b.distKm != null) return 1;
      return 0;
    });
  }, [matches, leagues, teams, users, currentUserId, currentUser, hasUserGps]);

  const filteredPins = useMemo(
    () => (filterKind === 'all' ? pins : pins.filter((p) => p.kind === filterKind)),
    [pins, filterKind]
  );

  const selectedPin = useMemo(
    () => filteredPins.find((p) => p.id === selectedId) || filteredPins[0] || null,
    [filteredPins, selectedId]
  );

  // Determine map center (selected pin -> user GPS -> India default)
  const centerLat = selectedPin?.lat ?? (hasUserGps ? currentUser!.lat! : 13.0827);
  const centerLng = selectedPin?.lng ?? (hasUserGps ? currentUser!.lng! : 80.2707);

  // Build OpenStreetMap embed URL around centerLat/centerLng
  const delta = 0.04;
  const bbox = `${(centerLng - delta).toFixed(5)},${(centerLat - delta).toFixed(5)},${(centerLng + delta).toFixed(5)},${(centerLat + delta).toFixed(5)}`;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${centerLat.toFixed(5)},${centerLng.toFixed(5)}`;
  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${centerLat},${centerLng}`;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Compass className="w-5 h-5 text-cyan-400" /> Map View
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Explore nearby matches, tournaments &amp; players on the map
          </p>
        </div>

        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-bold rounded-xl transition-all"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Open in Google Maps
        </a>
      </div>

      {/* Prompt if user hasn't enabled GPS */}
      {!hasUserGps && onNavigate && (
        <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Navigation className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <p className="text-xs text-amber-200">
              Enable your precise GPS location in <span className="font-bold">Profile</span> to sort pins by distance from you.
            </p>
          </div>
          <button
            onClick={() => onNavigate('profile')}
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg transition-all"
          >
            Set Location
          </button>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex gap-2 flex-wrap">
        {[
          { id: 'all', label: `All (${pins.length})` },
          { id: 'match', label: `Matches (${pins.filter((p) => p.kind === 'match').length})` },
          { id: 'tournament', label: `Tournaments (${pins.filter((p) => p.kind === 'tournament').length})` },
          { id: 'player', label: `Players (${pins.filter((p) => p.kind === 'player').length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilterKind(tab.id as 'all' | PinKind)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
              filterKind === tab.id
                ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Map + Pin List Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Interactive Map Frame */}
        <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col">
          <div className="relative w-full h-72 sm:h-96 bg-slate-950">
            <iframe
              key={`${centerLat}-${centerLng}`}
              title="GGPL Map"
              src={osmEmbedUrl}
              className="w-full h-full border-0"
              loading="lazy"
            />
          </div>
          {selectedPin && (
            <div className="p-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-slate-900/90">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                    selectedPin.kind === 'match'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : selectedPin.kind === 'tournament'
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-cyan-500/15 text-cyan-300'
                  }`}>
                    {selectedPin.kind}
                  </span>
                  <h3 className="text-sm font-bold text-white truncate">{selectedPin.title}</h3>
                </div>
                <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5 truncate">
                  <MapPin className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                  {selectedPin.locationText}
                  {selectedPin.distKm != null && (
                    <span className="text-emerald-400 font-semibold ml-1">
                      · {selectedPin.distKm < 1 ? '< 1 km away' : `${selectedPin.distKm.toFixed(1)} km away`}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedPin.matchId && onViewStats && (
                  <button
                    onClick={() => onViewStats(selectedPin.matchId!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 transition-all"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                    Stats
                  </button>
                )}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${selectedPin.lat},${selectedPin.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold rounded-xl transition-all"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Directions
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Pin List */}
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-3 space-y-2 max-h-[29rem] overflow-y-auto">
          {filteredPins.length === 0 ? (
            <div className="text-center py-12 px-4">
              <MapPin className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-xs font-semibold text-slate-300">No pinned locations yet</p>
              <p className="text-[11px] text-slate-500 mt-1">
                Matches, tournaments, and players with locations will appear here automatically.
              </p>
            </div>
          ) : (
            filteredPins.map((pin) => {
              const isSelected = selectedPin?.id === pin.id;
              const Icon = pin.kind === 'match' ? Swords : pin.kind === 'tournament' ? Trophy : User;
              return (
                <motion.button
                  key={pin.id}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => setSelectedId(pin.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 ${
                    isSelected
                      ? 'bg-cyan-500/15 border-cyan-500/40'
                      : 'bg-slate-950/40 border-slate-800/60 hover:border-slate-700'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 ${
                    pin.kind === 'match'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : pin.kind === 'tournament'
                      ? 'bg-amber-500/15 text-amber-400'
                      : 'bg-cyan-500/15 text-cyan-400'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-white truncate">{pin.title}</p>
                      {pin.distKm != null && (
                        <span className="text-[10px] font-bold text-emerald-300 flex-shrink-0">
                          {pin.distKm < 1 ? '< 1 km' : `${pin.distKm.toFixed(1)} km`}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{pin.locationText}</p>
                    <p className="text-[10px] text-slate-500 truncate mt-0.5">{pin.subtitle}</p>
                  </div>
                </motion.button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
