import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Car,
  CheckCircle2,
  ExternalLink,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { api, setUnauthorizedHandler } from './api';
import {
  getStoredToken,
  getUserAppUrl,
  resetRuntimeConfig,
  setRuntimeConfig,
  setStoredToken,
} from './config';
import LoginView from './components/LoginView';
import {
  AddSpotModal,
  AllotSpotModal,
  QrCodeModal,
  SettingsModal,
  SpotDetailModal,
} from './components/Modals';

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [spots, setSpots] = useState([]);
  const [summary, setSummary] = useState({ total: 0, occupied: 0, vacant: 0, occupancy_rate: 0, zones: [] });
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  const [zoneFilter, setZoneFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('grid');

  const [allotTarget, setAllotTarget] = useState(undefined); // undefined = closed, null = next vacant, spot = specific
  const [detailSpot, setDetailSpot] = useState(null);
  const [qrSpot, setQrSpot] = useState(null);
  const [showAddSpot, setShowAddSpot] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const handleLogout = useCallback(() => {
    setStoredToken('');
    setUser(null);
    setSpots([]);
    setLogs([]);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      handleLogout();
      notify('Session expired. Please sign in again.', 'error');
    });
  }, [handleLogout, notify]);

  useEffect(() => {
    async function verifyExistingSession() {
      if (!getStoredToken()) {
        setAuthChecked(true);
        return;
      }
      try {
        const res = await api.me();
        setUser(res.user);
      } catch {
        setStoredToken('');
      } finally {
        setAuthChecked(true);
      }
    }
    verifyExistingSession();
  }, []);

  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [spotsRes, activityRes] = await Promise.all([api.getSpots(), api.getActivity()]);
      setSpots(spotsRes.spots || []);
      setSummary(spotsRes.summary || { total: 0, occupied: 0, vacant: 0, occupancy_rate: 0, zones: [] });
      setLogs(activityRes.logs || []);
    } catch (err) {
      if (!silent) notify(err.message || 'Failed to sync parking data', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (!user) return;
    fetchData();
    const timer = setInterval(() => fetchData(true), 8000);
    return () => clearInterval(timer);
  }, [user, fetchData]);

  async function handleLogin(username, password) {
    const res = await api.login(username, password);
    setStoredToken(res.token);
    setUser(res.user);
    notify(`Signed in as ${res.user.display_name}`);
  }

  async function handleAllotSubmit(payload) {
    if (allotTarget === null) {
      const res = await api.assignNext(payload);
      setAllotTarget(undefined);
      await fetchData(true);
      notify(`Allotted ${res.spot.id} (${res.spot.zone})`);
      setQrSpot(res.spot);
    } else if (allotTarget) {
      const res = await api.assignSpot(allotTarget.id, payload);
      setAllotTarget(undefined);
      await fetchData(true);
      notify(`Allotted ${res.spot.id}`);
    }
  }

  async function handleVacateSpot(spotId) {
    await api.freeSpot(spotId);
    await fetchData(true);
    notify(`Spot ${spotId} marked vacant`);
  }

  async function handleCreateSpot(payload) {
    const res = await api.createSpot(payload);
    await fetchData(true);
    notify(`Added ${res.spot.id} to ${res.spot.zone}`);
  }

  async function handleDeleteSpot(spotId) {
    await api.deleteSpot(spotId);
    await fetchData(true);
    notify(`Removed ${spotId}`);
  }

  async function handleResetDemo() {
    const res = await api.resetDemo();
    setSpots(res.spots || []);
    setSummary(res.summary);
    await fetchData(true);
    notify('Parking lot reset to initial 30-spot demo state');
  }

  const zones = useMemo(() => summary.zones.map((z) => z.zone), [summary.zones]);

  const filteredSpots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return spots.filter((s) => {
      if (zoneFilter !== 'All' && s.zone !== zoneFilter) return false;
      if (statusFilter === 'vacant' && s.occupied) return false;
      if (statusFilter === 'occupied' && !s.occupied) return false;
      if (q) {
        const hay = `${s.id} ${s.name} ${s.zone} ${s.spot_type} ${s.vehicle_number} ${s.driver_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [spots, zoneFilter, statusFilter, searchQuery]);

  if (!authChecked) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <p>Checking admin session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView onLoginSuccess={handleLogin} onOpenSettings={() => setShowSettings(true)} />
        {showSettings && (
          <SettingsModal
            onClose={() => setShowSettings(false)}
            onSave={(cfg) => {
              setRuntimeConfig(cfg);
              notify('Updated endpoint settings');
            }}
            onReset={() => {
              resetRuntimeConfig();
              notify('Restored default URLs');
            }}
          />
        )}
      </>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-badge small">
            <Car size={20} />
          </div>
          <div>
            <div className="brand-title-row">
              <h2>ParkEase Admin</h2>
              <span className="role-pill">
                <ShieldCheck size={13} /> {user.role}
              </span>
            </div>
            <p className="topbar-sub">Real-time Allotment, Vacancy Control & QR Dispatch</p>
          </div>
        </div>

        <div className="topbar-actions">
          <a
            href={getUserAppUrl()}
            target="_blank"
            rel="noreferrer"
            className="btn-ghost"
            title="Open the User Web App"
          >
            <ExternalLink size={16} /> User Web App
          </a>
          <button className="btn-ghost" onClick={() => setShowSettings(true)}>
            <Settings2 size={16} /> URLs
          </button>
          <button className="btn-ghost" onClick={handleResetDemo} title="Restore sample demo state">
            <RotateCcw size={16} /> Reset Demo
          </button>
          <button className="btn-ghost danger" onClick={handleLogout}>
            <LogOut size={16} /> Logout
          </button>
        </div>
      </header>

      <main className="main-container">
        <section className="kpi-grid">
          <div className="kpi-card">
            <span className="kpi-label">Total Capacity</span>
            <strong className="kpi-value">{summary.total}</strong>
            <span className="kpi-hint">{summary.zones.length} active zones</span>
          </div>
          <div className="kpi-card vacant">
            <span className="kpi-label">Vacant Spaces</span>
            <strong className="kpi-value">{summary.vacant}</strong>
            <span className="kpi-hint">Ready for immediate allotment</span>
          </div>
          <div className="kpi-card occupied">
            <span className="kpi-label">Occupied Spaces</span>
            <strong className="kpi-value">{summary.occupied}</strong>
            <span className="kpi-hint">{summary.occupancy_rate}% lot utilization</span>
          </div>
          <div className="kpi-card action-card">
            <span className="kpi-label">Quick Gate Dispatch</span>
            <button className="btn-primary btn-full" onClick={() => setAllotTarget(null)}>
              <Sparkles size={17} /> Allot Next Vacant + QR
            </button>
            <button className="btn-secondary btn-full" onClick={() => setShowAddSpot(true)}>
              <Plus size={16} /> Add New Spot
            </button>
          </div>
        </section>

        {summary.zones.length > 0 && (
          <section className="zones-strip">
            {summary.zones.map((z) => {
              const pct = z.total ? Math.round((z.occupied / z.total) * 100) : 0;
              return (
                <button
                  key={z.zone}
                  type="button"
                  className={`zone-chip-card ${zoneFilter === z.zone ? 'active' : ''}`}
                  onClick={() => setZoneFilter(zoneFilter === z.zone ? 'All' : z.zone)}
                >
                  <div className="zone-chip-head">
                    <strong>{z.zone}</strong>
                    <span>
                      {z.vacant} free / {z.total}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </button>
              );
            })}
          </section>
        )}

        <section className="controls-bar">
          <div className="tab-pills">
            <button
              className={`tab-pill ${activeTab === 'grid' ? 'active' : ''}`}
              onClick={() => setActiveTab('grid')}
            >
              Parking Bays ({filteredSpots.length})
            </button>
            <button
              className={`tab-pill ${activeTab === 'activity' ? 'active' : ''}`}
              onClick={() => setActiveTab('activity')}
            >
              <Activity size={15} /> Activity Log ({logs.length})
            </button>
          </div>

          {activeTab === 'grid' && (
            <div className="filters-group">
              <div className="search-box">
                <Search size={16} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search spot, plate, driver..."
                />
              </div>

              <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)}>
                <option value="All">All Zones</option>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>

              <div className="segmented">
                {['all', 'vacant', 'occupied'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={statusFilter === st ? 'active' : ''}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st[0].toUpperCase() + st.slice(1)}
                  </button>
                ))}
              </div>

              <button className="btn-secondary" onClick={() => fetchData()} title="Refresh now">
                <RefreshCw size={15} className={loading ? 'spin' : ''} />
              </button>
            </div>
          )}
        </section>

        {activeTab === 'grid' ? (
          filteredSpots.length === 0 ? (
            <div className="empty-state">
              <p>No parking bays match your current filters.</p>
              <button
                className="btn-secondary"
                onClick={() => {
                  setZoneFilter('All');
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <section className="spots-grid">
              {filteredSpots.map((spot) => (
                <div
                  key={spot.id}
                  className={`spot-card ${spot.occupied ? 'occupied' : 'vacant'}`}
                >
                  <div className="spot-card-top">
                    <div>
                      <span className="spot-id">{spot.id}</span>
                      <span className="spot-zone">{spot.zone}</span>
                    </div>
                    <span className={`type-badge ${spot.spot_type.toLowerCase().replace(/\s+/g, '-')}`}>
                      {spot.spot_type === 'EV Charging' && <Zap size={12} />}
                      {spot.spot_type}
                    </span>
                  </div>

                  <div className="spot-body" onClick={() => setDetailSpot(spot)}>
                    {spot.occupied ? (
                      <>
                        <div className="status-pill occupied">Occupied</div>
                        <div className="plate-tag">{spot.vehicle_number || 'NO PLATE'}</div>
                        <div className="driver-meta">{spot.driver_name || 'Guest Driver'}</div>
                      </>
                    ) : (
                      <>
                        <div className="status-pill vacant">
                          <CheckCircle2 size={13} /> Vacant
                        </div>
                        <div className="vacant-label">Available for parking</div>
                      </>
                    )}
                  </div>

                  <div className="spot-actions">
                    <button
                      type="button"
                      className="btn-mini"
                      onClick={() => setQrSpot(spot)}
                      title="View QR Pass"
                    >
                      <QrCode size={15} /> QR
                    </button>
                    {spot.occupied ? (
                      <button
                        type="button"
                        className="btn-mini vacate"
                        onClick={() => handleVacateSpot(spot.id)}
                      >
                        Mark Vacant
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-mini allot"
                        onClick={() => setAllotTarget(spot)}
                      >
                        Allot Spot
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </section>
          )
        ) : (
          <section className="activity-panel">
            {logs.length === 0 ? (
              <div className="empty-state">No activity recorded yet.</div>
            ) : (
              <div className="activity-list">
                {logs.map((item) => (
                  <div key={item.id} className="activity-row">
                    <span className={`action-tag ${item.action.toLowerCase()}`}>{item.action}</span>
                    <div className="activity-main">
                      <strong>Spot {item.spot_id}</strong>
                      <span>{item.details || 'Updated status'}</span>
                    </div>
                    <div className="activity-meta">
                      <span>by {item.actor}</span>
                      <time>{new Date(item.created_at).toLocaleString()}</time>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {allotTarget !== undefined && (
        <AllotSpotModal
          spot={allotTarget}
          zones={zones}
          onClose={() => setAllotTarget(undefined)}
          onSubmit={handleAllotSubmit}
        />
      )}

      {detailSpot && (
        <SpotDetailModal
          spot={detailSpot}
          onClose={() => setDetailSpot(null)}
          onVacate={handleVacateSpot}
          onDelete={handleDeleteSpot}
          onOpenQr={(spot) => {
            setDetailSpot(null);
            setQrSpot(spot);
          }}
        />
      )}

      {qrSpot && <QrCodeModal spot={qrSpot} onClose={() => setQrSpot(null)} />}

      {showAddSpot && (
        <AddSpotModal
          zones={zones}
          onClose={() => setShowAddSpot(false)}
          onSubmit={handleCreateSpot}
        />
      )}

      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          onSave={(cfg) => {
            setRuntimeConfig(cfg);
            fetchData();
            notify('Updated endpoint settings');
          }}
          onReset={() => {
            resetRuntimeConfig();
            fetchData();
            notify('Restored default URLs');
          }}
        />
      )}

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </div>
  );
}
