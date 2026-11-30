import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Car,
  CheckCircle2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Settings2,
  Ticket,
  X,
  Zap,
} from 'lucide-react';
import { userApi } from './api';
import { DEFAULT_USER_CONFIG, getApiUrl, resetApiUrl, setApiUrl } from './config';

function readSpotIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('id') || '').trim();
}

export default function App() {
  const [selectedSpotId, setSelectedSpotId] = useState(readSpotIdFromUrl);
  const [spots, setSpots] = useState([]);
  const [summary, setSummary] = useState({ total: 0, occupied: 0, vacant: 0, zones: [] });
  const [spotDetail, setSpotDetail] = useState(null);
  const [claimedPass, setClaimedPass] = useState(null);

  const [zoneFilter, setZoneFilter] = useState('All');
  const [vacantOnly, setVacantOnly] = useState(false);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [apiInput, setApiInput] = useState(getApiUrl());

  const navigateToSpot = useCallback((spotId) => {
    const url = new URL(window.location.href);
    if (spotId) url.searchParams.set('id', spotId);
    else url.searchParams.delete('id');
    window.history.pushState({}, '', url);
    setSelectedSpotId(spotId || '');
    setClaimedPass(null);
    setError('');
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setSelectedSpotId(readSpotIdFromUrl());
      setClaimedPass(null);
      setError('');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      if (selectedSpotId) {
        const spot = await userApi.getSpot(selectedSpotId);
        setSpotDetail(spot);
      } else {
        const data = await userApi.getSpots();
        setSpots(data.spots || []);
        setSummary(data.summary || { total: 0, occupied: 0, vacant: 0, zones: [] });
      }
    } catch (err) {
      setError(err.message || 'Unable to reach ParkEase server');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedSpotId]);

  useEffect(() => {
    loadData();
    const timer = setInterval(() => loadData(true), 8000);
    return () => clearInterval(timer);
  }, [loadData]);

  async function handleClaimSpot(e) {
    e.preventDefault();
    if (!spotDetail) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await userApi.assignSpot(spotDetail.id, {
        vehicle_number: vehicleNumber.trim(),
        driver_name: driverName.trim(),
      });
      setSpotDetail(res.spot);
      setClaimedPass(res.spot);
    } catch (err) {
      setError(err.message || 'Could not claim this spot');
      await loadData(true);
    } finally {
      setSubmitting(false);
    }
  }

  const zones = useMemo(() => summary.zones.map((z) => z.zone), [summary.zones]);

  const visibleSpots = useMemo(() => {
    return spots.filter((s) => {
      if (zoneFilter !== 'All' && s.zone !== zoneFilter) return false;
      if (vacantOnly && s.occupied) return false;
      return true;
    });
  }, [spots, zoneFilter, vacantOnly]);

  return (
    <div className="user-shell">
      <header className="user-header">
        <div className="user-header-inner">
          <button type="button" className="brand-link" onClick={() => navigateToSpot('')}>
            <div className="user-logo">
              <Car size={20} />
            </div>
            <div>
              <strong>ParkEase</strong>
              <span>Live Driver Portal</span>
            </div>
          </button>

          <div className="header-right">
            <button
              type="button"
              className="icon-btn"
              onClick={() => loadData()}
              title="Refresh availability"
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                setApiInput(getApiUrl());
                setShowSettings(true);
              }}
              title="Backend URL Settings"
            >
              <Settings2 size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="user-main">
        {selectedSpotId ? (
          <div className="checkin-wrap">
            <button type="button" className="back-link" onClick={() => navigateToSpot('')}>
              <ArrowLeft size={16} /> View All Vacant Spots
            </button>

            {loading ? (
              <div className="checkin-card center-card">
                <div className="spinner" />
                <p>Checking live status for {selectedSpotId}...</p>
              </div>
            ) : error && !spotDetail ? (
              <div className="checkin-card center-card">
                <AlertCircle size={40} className="icon-danger" />
                <h2>Spot Unavailable</h2>
                <p className="muted">{error}</p>
                <button type="button" className="btn-primary" onClick={() => navigateToSpot('')}>
                  Browse Available Spots
                </button>
              </div>
            ) : claimedPass ? (
              <div className="checkin-card pass-card">
                <div className="pass-badge">
                  <CheckCircle2 size={42} />
                </div>
                <span className="eyebrow">DIGITAL ENTRY PASS</span>
                <h1>Spot {claimedPass.id} Confirmed!</h1>
                <p className="muted">Show this screen to the gate attendant upon arrival.</p>

                <div className="pass-details">
                  <div>
                    <span>Zone</span>
                    <strong>{claimedPass.zone}</strong>
                  </div>
                  <div>
                    <span>Bay Type</span>
                    <strong>{claimedPass.spot_type}</strong>
                  </div>
                  <div>
                    <span>Vehicle</span>
                    <strong>{claimedPass.vehicle_number || 'Walk-in / Unspecified'}</strong>
                  </div>
                  <div>
                    <span>Checked In</span>
                    <strong>
                      {claimedPass.occupied_at
                        ? new Date(claimedPass.occupied_at).toLocaleTimeString()
                        : 'Just now'}
                    </strong>
                  </div>
                </div>

                <button type="button" className="btn-outline" onClick={() => navigateToSpot('')}>
                  Back to Live Parking Map
                </button>
              </div>
            ) : spotDetail?.occupied ? (
              <div className="checkin-card center-card">
                <AlertCircle size={42} className="icon-danger" />
                <span className="spot-pill occupied">{spotDetail.id} • Occupied</span>
                <h2>This spot is currently taken</h2>
                <p className="muted">
                  {spotDetail.zone} ({spotDetail.spot_type}) is occupied right now. Pick another open
                  spot below.
                </p>
                <button type="button" className="btn-primary" onClick={() => navigateToSpot('')}>
                  Find a Vacant Spot
                </button>
              </div>
            ) : (
              spotDetail && (
                <div className="checkin-card">
                  <div className="spot-banner">
                    <span className="spot-pill vacant">Vacant & Ready</span>
                    <h1>{spotDetail.name}</h1>
                    <p>
                      <MapPin size={15} /> {spotDetail.zone} • {spotDetail.spot_type}
                    </p>
                  </div>

                  <form onSubmit={handleClaimSpot} className="claim-form">
                    <label className="field">
                      <span>Vehicle Plate Number (Optional)</span>
                      <input
                        type="text"
                        value={vehicleNumber}
                        onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                        placeholder="e.g. KA-01-MJ-4821"
                      />
                    </label>
                    <label className="field">
                      <span>Driver Name (Optional)</span>
                      <input
                        type="text"
                        value={driverName}
                        onChange={(e) => setDriverName(e.target.value)}
                        placeholder="Your name"
                      />
                    </label>

                    {error && <div className="alert-error">{error}</div>}

                    <button type="submit" className="btn-primary btn-lg" disabled={submitting}>
                      <Ticket size={18} />
                      {submitting ? 'Confirming Spot...' : `Confirm & Park in ${spotDetail.id}`}
                    </button>
                  </form>
                </div>
              )
            )}
          </div>
        ) : (
          <>
            <section className="hero-banner">
              <div>
                <span className="hero-pill">LIVE OCCUPANCY</span>
                <h1>Find & Claim a Vacant Spot</h1>
                <p>
                  Scan any bay QR code or pick an available parking spot below for instant entry
                  check-in.
                </p>
              </div>
              <div className="hero-stats">
                <div className="hero-stat-box vacant">
                  <strong>{summary.vacant}</strong>
                  <span>Vacant Now</span>
                </div>
                <div className="hero-stat-box">
                  <strong>{summary.total}</strong>
                  <span>Total Bays</span>
                </div>
              </div>
            </section>

            <section className="user-filters">
              <div className="zone-pills">
                <button
                  type="button"
                  className={zoneFilter === 'All' ? 'active' : ''}
                  onClick={() => setZoneFilter('All')}
                >
                  All Zones
                </button>
                {zones.map((z) => (
                  <button
                    key={z}
                    type="button"
                    className={zoneFilter === z ? 'active' : ''}
                    onClick={() => setZoneFilter(z)}
                  >
                    {z}
                  </button>
                ))}
              </div>

              <label className="toggle-vacant">
                <input
                  type="checkbox"
                  checked={vacantOnly}
                  onChange={(e) => setVacantOnly(e.target.checked)}
                />
                <span>Vacant only</span>
              </label>
            </section>

            {error && <div className="alert-error">{error}</div>}

            {loading ? (
              <div className="center-loading">
                <div className="spinner" />
                <p>Loading live parking availability...</p>
              </div>
            ) : (
              <section className="user-grid">
                {visibleSpots.map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    disabled={spot.occupied}
                    className={`bay-tile ${spot.occupied ? 'occupied' : 'vacant'}`}
                    onClick={() => navigateToSpot(spot.id)}
                  >
                    <div className="bay-top">
                      <span className="bay-id">{spot.id}</span>
                      {spot.spot_type === 'EV Charging' && (
                        <span className="ev-tag">
                          <Zap size={12} /> EV
                        </span>
                      )}
                      {spot.spot_type === 'VIP' && <span className="vip-tag">VIP</span>}
                    </div>
                    <div className="bay-zone">{spot.zone}</div>
                    <div className="bay-status">
                      {spot.occupied ? 'Occupied' : 'Tap to Park ->'}
                    </div>
                  </button>
                ))}
              </section>
            )}
          </>
        )}
      </main>

      {showSettings && (
        <div className="modal-backdrop" onClick={() => setShowSettings(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Backend API URL</h3>
              <button className="icon-btn" onClick={() => setShowSettings(false)}>
                <X size={16} />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setApiUrl(apiInput);
                setShowSettings(false);
                loadData();
              }}
              className="claim-form"
            >
              <label className="field">
                <span>Flask Backend Endpoint</span>
                <input
                  type="url"
                  value={apiInput}
                  onChange={(e) => setApiInput(e.target.value)}
                  required
                />
              </label>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    resetApiUrl();
                    setApiInput(DEFAULT_USER_CONFIG.apiUrl);
                  }}
                >
                  <RotateCcw size={14} /> Reset
                </button>
                <button type="submit" className="btn-primary">
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
