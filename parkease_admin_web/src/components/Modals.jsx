import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Car,
  Check,
  Copy,
  ExternalLink,
  Plus,
  QrCode,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_CONFIG, getApiUrl, getUserAppUrl } from '../config';

export function AllotSpotModal({ spot, zones, onClose, onSubmit }) {
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [driverName, setDriverName] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedZone, setSelectedZone] = useState(zones?.[0] || 'All');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isNextMode = !spot;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onSubmit({
        vehicle_number: vehicleNumber.trim(),
        driver_name: driverName.trim(),
        notes: notes.trim(),
        ...(isNextMode ? { zone: selectedZone } : {}),
      });
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{isNextMode ? 'Allot Next Vacant Spot' : `Allot ${spot.name} (${spot.id})`}</h3>
            <p className="modal-sub">
              {isNextMode
                ? 'Automatically picks the first available parking bay'
                : `${spot.zone} • ${spot.spot_type}`}
            </p>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          {isNextMode && (
            <label className="field">
              <span>Preferred Zone</span>
              <select value={selectedZone} onChange={(e) => setSelectedZone(e.target.value)}>
                <option value="All">Any Vacant Zone</option>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="field">
            <span>Vehicle Plate Number (Optional)</span>
            <input
              type="text"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
              placeholder="e.g. KA-01-MJ-4821"
              autoFocus
            />
          </label>

          <label className="field">
            <span>Driver / Visitor Name (Optional)</span>
            <input
              type="text"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="e.g. Aarav Sharma"
            />
          </label>

          <label className="field">
            <span>Gate Notes (Optional)</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Visitor pass, 2-hour stay"
            />
          </label>

          {error && <div className="alert-error">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={loading}>
              <Car size={16} />
              {loading ? 'Allotting...' : 'Confirm Allotment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SpotDetailModal({ spot, onClose, onVacate, onOpenQr, onDelete }) {
  const [loading, setLoading] = useState(false);

  async function handleVacate() {
    setLoading(true);
    try {
      await onVacate(spot.id);
      onClose();
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    setLoading(true);
    try {
      await onDelete(spot.id);
      onClose();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>
              {spot.name} ({spot.id})
            </h3>
            <p className="modal-sub">
              {spot.zone} • {spot.spot_type}
            </p>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="detail-grid">
          <div className="detail-row">
            <span>Status</span>
            <strong className={spot.occupied ? 'text-occupied' : 'text-vacant'}>
              {spot.occupied ? 'Occupied' : 'Vacant'}
            </strong>
          </div>
          <div className="detail-row">
            <span>Vehicle Plate</span>
            <strong>{spot.vehicle_number || 'Not recorded'}</strong>
          </div>
          <div className="detail-row">
            <span>Driver Name</span>
            <strong>{spot.driver_name || 'Walk-in / Guest'}</strong>
          </div>
          <div className="detail-row">
            <span>Assigned By</span>
            <strong>{spot.assigned_by === 'user_qr' ? 'Driver QR Check-in' : spot.assigned_by || '—'}</strong>
          </div>
          <div className="detail-row">
            <span>Occupied Since</span>
            <strong>{spot.occupied_at ? new Date(spot.occupied_at).toLocaleString() : '—'}</strong>
          </div>
          {spot.notes && (
            <div className="detail-row">
              <span>Notes</span>
              <strong>{spot.notes}</strong>
            </div>
          )}
        </div>

        <div className="modal-actions space-between">
          <div className="action-group">
            <button type="button" className="btn-secondary" onClick={() => onOpenQr(spot)}>
              <QrCode size={16} /> Show QR
            </button>
            {!spot.occupied && (
              <button type="button" className="btn-danger-outline" onClick={handleDelete} disabled={loading}>
                <Trash2 size={16} /> Remove Spot
              </button>
            )}
          </div>
          {spot.occupied ? (
            <button type="button" className="btn-success" onClick={handleVacate} disabled={loading}>
              {loading ? 'Updating...' : 'Mark Vacant'}
            </button>
          ) : (
            <button type="button" className="btn-secondary" onClick={onClose}>
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function QrCodeModal({ spot, onClose }) {
  const [copied, setCopied] = useState(false);
  const userUrl = `${getUserAppUrl()}/?id=${encodeURIComponent(spot.id)}`;

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(userUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card qr-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Driver QR Pass — {spot.id}</h3>
            <p className="modal-sub">
              {spot.zone} • {spot.spot_type}
            </p>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="qr-frame">
          <QRCodeSVG value={userUrl} size={210} includeMargin />
        </div>

        <p className="qr-caption">
          Scanning opens the hosted <strong>User Web App</strong> for spot <strong>{spot.id}</strong>.
        </p>

        <div className="qr-url-box">
          <code>{userUrl}</code>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={copyUrl}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? 'Copied!' : 'Copy Link'}
          </button>
          <a href={userUrl} target="_blank" rel="noreferrer" className="btn-primary">
            <ExternalLink size={16} /> Open User Web App
          </a>
        </div>
      </div>
    </div>
  );
}

export function AddSpotModal({ zones, onClose, onSubmit }) {
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [zone, setZone] = useState(zones?.[0] || 'Zone A (Ground)');
  const [spotType, setSpotType] = useState('Standard');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await onSubmit({
        id: id.trim(),
        name: name.trim(),
        zone,
        spot_type: spotType,
      });
      onClose();
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Add New Parking Spot</h3>
            <p className="modal-sub">Expand lot capacity in real time</p>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="field">
            <span>Spot ID (Leave blank to auto-generate)</span>
            <input
              type="text"
              value={id}
              onChange={(e) => setId(e.target.value.toUpperCase())}
              placeholder="e.g. S31 or V5"
            />
          </label>

          <label className="field">
            <span>Display Name (Optional)</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Spot 31"
            />
          </label>

          <label className="field">
            <span>Zone</span>
            <select value={zone} onChange={(e) => setZone(e.target.value)}>
              {Array.from(new Set([...zones, 'Zone A (Ground)', 'Zone B (Covered)', 'Zone C (EV & VIP)'])).map(
                (z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                )
              )}
            </select>
          </label>

          <label className="field">
            <span>Bay Type</span>
            <select value={spotType} onChange={(e) => setSpotType(e.target.value)}>
              <option value="Standard">Standard</option>
              <option value="EV Charging">EV Charging</option>
              <option value="VIP">VIP</option>
              <option value="Accessible">Accessible</option>
            </select>
          </label>

          {error && <div className="alert-error">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={loading}>
              <Plus size={16} />
              {loading ? 'Creating...' : 'Create Spot'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SettingsModal({ onClose, onSave, onReset }) {
  const [apiUrl, setApiUrl] = useState(getApiUrl());
  const [userAppUrl, setUserAppUrl] = useState(getUserAppUrl());

  function handleSave(e) {
    e.preventDefault();
    onSave({ apiUrl, userAppUrl });
    onClose();
  }

  function handleResetDefaults() {
    onReset();
    setApiUrl(DEFAULT_CONFIG.apiUrl);
    setUserAppUrl(DEFAULT_CONFIG.userAppUrl);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>Hosting & Endpoint Settings</h3>
            <p className="modal-sub">Point this Admin App to your hosted Backend & User Web App</p>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} className="modal-form">
          <label className="field">
            <span>Flask Backend API URL</span>
            <input
              type="url"
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://parkease-api.onrender.com"
              required
            />
          </label>

          <label className="field">
            <span>Hosted User Web App URL (for QR links)</span>
            <input
              type="url"
              value={userAppUrl}
              onChange={(e) => setUserAppUrl(e.target.value)}
              placeholder="https://parkease-user.vercel.app"
              required
            />
          </label>

          <div className="modal-actions space-between">
            <button type="button" className="btn-secondary" onClick={handleResetDefaults}>
              <RotateCcw size={15} /> Reset Defaults
            </button>
            <div className="action-group">
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
