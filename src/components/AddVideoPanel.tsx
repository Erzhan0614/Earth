import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Video, VideoAspectRatio } from '../types/video';
import {
  extractFirstFrame,
  getFileWithPermission,
  parseTags,
  readVideoFilesFromDirectory,
  readVideoMetadata,
} from '../services/videoStorage';
import type { CreateOwnerMovieInput } from '../services/ownerApi';
import {
  getCountries,
  getCityCountForRegion,
  getRegionsForCountry,
  resolveCountryRegionAnchor,
} from '../data/globalGeo';
import styles from './AddVideoPanel.module.css';

interface VideoDraft {
  id: string;
  title: string;
  filePath: string;
  previewSrc: string;
  location: {
    countryCode: string;
    country: string;
    stateOrRegionCode: string;
    stateOrRegion: string;
    lat: string;
    lng: string;
  };
  notes: string;
  showAdvancedLocation: boolean;
  aspectRatio: VideoAspectRatio;
  resolution: { width: number; height: number };
  handle: FileSystemFileHandle;
  serverLocalPath: string;
  tags: string;
  city: string;
}

interface AddVideoPanelProps {
  onAddVideos: (entries: Array<{ video: Video; handle: FileSystemFileHandle }>) => Promise<void>;
  onFlowOpenChange?: (open: boolean) => void;
  ownerMode?: boolean;
  onAddOwnerVideos?: (payloads: CreateOwnerMovieInput[]) => Promise<void>;
}

function draftFromFile(file: File, handle: FileSystemFileHandle, meta: { width: number; height: number; aspectRatio: VideoAspectRatio }): VideoDraft {
  const id = `video-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const title = file.name.replace(/\.[^.]+$/, '');
  return {
    id,
    title,
    filePath: file.name,
    previewSrc: URL.createObjectURL(file),
    location: {
      countryCode: '',
      country: '',
      stateOrRegionCode: '',
      stateOrRegion: '',
      lat: '',
      lng: '',
    },
    notes: '',
    showAdvancedLocation: false,
    aspectRatio: meta.aspectRatio,
    resolution: { width: meta.width, height: meta.height },
    handle,
    serverLocalPath: '',
    tags: '',
    city: '',
  };
}

export function AddVideoPanel({
  onAddVideos,
  onFlowOpenChange,
  ownerMode = false,
  onAddOwnerVideos,
}: AddVideoPanelProps) {
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<VideoDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countries, setCountries] = useState<Array<{ code: string; name: string }>>([]);
  const [regionsByCountryCode, setRegionsByCountryCode] = useState<Record<string, Array<{ code: string; name: string }>>>({});
  const [cityCountByRegionKey, setCityCountByRegionKey] = useState<Record<string, number>>({});
  const draftsRef = useRef<VideoDraft[]>([]);

  const closeModal = () => {
    drafts.forEach((draft) => URL.revokeObjectURL(draft.previewSrc));
    setDrafts([]);
    setOpen(false);
  };

  useEffect(() => {
    onFlowOpenChange?.(open);
  }, [open, onFlowOpenChange]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      closeModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, drafts]);

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  useEffect(() => {
    return () => {
      draftsRef.current.forEach((draft) => URL.revokeObjectURL(draft.previewSrc));
    };
  }, []);

  const canSubmit = useMemo(() => {
    if (drafts.length === 0) return false;
    const requiresRegionSelection = (countryCode: string): boolean => {
      if (!countryCode) return true;
      const regions = regionsByCountryCode[countryCode];
      if (!regions) return true;
      return regions.length > 0;
    };
    const geoOk = drafts.every(
      (d) => {
        const countryCode = d.location.countryCode.trim();
        if (countryCode.length === 0) return false;
        if (!requiresRegionSelection(countryCode)) return true;
        return d.location.stateOrRegionCode.trim().length > 0;
      }
    );
    if (!geoOk) return false;
    if (ownerMode) {
      return drafts.every((d) => d.serverLocalPath.trim().length > 0);
    }
    return true;
  }, [drafts, ownerMode, regionsByCountryCode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const allCountries = await getCountries();
      if (!cancelled) setCountries(allCountries);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadRegionsForCountry = async (countryCode: string) => {
    if (!countryCode || regionsByCountryCode[countryCode]) return;
    const regions = await getRegionsForCountry(countryCode);
    setRegionsByCountryCode((prev) => ({ ...prev, [countryCode]: regions }));
  };

  const loadCityCountForRegion = async (countryCode: string, stateOrRegionCode: string) => {
    const key = `${countryCode}:${stateOrRegionCode}`;
    if (cityCountByRegionKey[key] != null) return;
    const count = await getCityCountForRegion(countryCode, stateOrRegionCode);
    setCityCountByRegionKey((prev) => ({ ...prev, [key]: count }));
  };

  const loadFromHandles = async (handles: FileSystemFileHandle[]) => {
    const nextDrafts: VideoDraft[] = [];
    for (const handle of handles) {
      const file = await getFileWithPermission(handle);
      const meta = await readVideoMetadata(file);
      nextDrafts.push(draftFromFile(file, handle, meta));
    }
    setDrafts((prev) => {
      prev.forEach((draft) => URL.revokeObjectURL(draft.previewSrc));
      return nextDrafts;
    });
    setOpen(true);
  };

  const pickFiles = async () => {
    setError(null);
    try {
      const handles = await (window as any).showOpenFilePicker({
        types: [
          {
            description: 'Videos',
            accept: {
              'video/quicktime': ['.mov'],
              'video/*': ['.mov', '.mp4'],
            },
          },
        ],
        multiple: true,
      });
      await loadFromHandles(handles);
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') setError('Could not open file picker.');
    }
  };

  const pickFolder = async () => {
    setError(null);
    try {
      const dir = await (window as any).showDirectoryPicker();
      const handles = await readVideoFilesFromDirectory(dir);
      if (handles.length === 0) {
        setError('No .mov or .mp4 files found in that folder.');
        return;
      }
      await loadFromHandles(handles);
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') setError('Could not open folder picker.');
    }
  };

  const updateDraft = (id: string, patch: Partial<VideoDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const applyCountryRegionToAll = (sourceDraft: VideoDraft) => {
    if (!sourceDraft.location.countryCode) return;
    setDrafts((prev) =>
      prev.map((draft) => ({
        ...draft,
        location: {
          ...draft.location,
          countryCode: sourceDraft.location.countryCode,
          country: sourceDraft.location.country,
          stateOrRegionCode: sourceDraft.location.stateOrRegionCode,
          stateOrRegion: sourceDraft.location.stateOrRegion,
        },
      }))
    );
  };

  const submit = async () => {
    if (!canSubmit || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (ownerMode && onAddOwnerVideos) {
        const payloads: CreateOwnerMovieInput[] = [];
        for (const draft of drafts) {
          // Do not send large base64 thumbnails in owner create payloads.
          // Backend creates/repairs thumbnails from localFilePath.
          const thumbnailPath = '';
          const regionAnchor = await resolveCountryRegionAnchor(
            draft.location.countryCode,
            draft.location.stateOrRegionCode
          );
          if (!regionAnchor) {
            throw new Error('Missing country/region anchor');
          }
          const parsedLat = draft.location.lat.trim() === '' ? NaN : Number(draft.location.lat);
          const parsedLng = draft.location.lng.trim() === '' ? NaN : Number(draft.location.lng);
          const manualCoordsValid = Number.isFinite(parsedLat) && Number.isFinite(parsedLng);
          const anchorLat = manualCoordsValid ? parsedLat : regionAnchor.lat;
          const anchorLng = manualCoordsValid ? parsedLng : regionAnchor.lng;
          payloads.push({
            title: draft.title.trim() || draft.filePath,
            localFilePath: draft.serverLocalPath.trim(),
            country: draft.location.country,
            stateOrRegion: draft.location.stateOrRegion,
            city: draft.city.trim() || undefined,
            notes: draft.notes.trim() || undefined,
            tags: parseTags(draft.tags),
            latitude: anchorLat,
            longitude: anchorLng,
            aspectRatio: draft.aspectRatio,
            thumbnailPath,
          });
        }
        await onAddOwnerVideos(payloads);
        closeModal();
        return;
      }

      const entries: Array<{ video: Video; handle: FileSystemFileHandle }> = [];
      for (const draft of drafts) {
        const file = await getFileWithPermission(draft.handle);
        const thumbnailPath = await extractFirstFrame(file);
        const regionAnchor = await resolveCountryRegionAnchor(
          draft.location.countryCode,
          draft.location.stateOrRegionCode
        );
        if (!regionAnchor) {
          throw new Error('Missing country/region anchor');
        }
        const parsedLat = draft.location.lat.trim() === '' ? NaN : Number(draft.location.lat);
        const parsedLng = draft.location.lng.trim() === '' ? NaN : Number(draft.location.lng);
        const manualCoordsValid = Number.isFinite(parsedLat) && Number.isFinite(parsedLng);
        const anchorLat = manualCoordsValid ? parsedLat : regionAnchor.lat;
        const anchorLng = manualCoordsValid ? parsedLng : regionAnchor.lng;

        entries.push({
          handle: draft.handle,
          video: {
            id: draft.id,
            title: draft.title.trim() || draft.filePath,
            filePath: draft.filePath,
            thumbnailPath,
            countryCode: draft.location.countryCode,
            country: draft.location.country,
            stateOrRegionCode: draft.location.stateOrRegionCode,
            stateOrRegion: draft.location.stateOrRegion,
            latitude: manualCoordsValid ? parsedLat : undefined,
            longitude: manualCoordsValid ? parsedLng : undefined,
            location: {
              lat: anchorLat,
              lng: anchorLng,
              country: draft.location.country,
              stateOrRegion: draft.location.stateOrRegion,
            },
            notes: draft.notes.trim() || undefined,
            aspectRatio: draft.aspectRatio,
            resolution: draft.resolution,
          },
        });
      }
      await onAddVideos(entries);
      closeModal();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not save videos.';
      setError(message || 'Could not save videos.');
    } finally {
      setSaving(false);
    }
  };

  const modal =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div className={styles.modal}>
            <div className={styles.modalCard}>
              <h3>New videos</h3>
              <div className={styles.list}>
                {drafts.map((draft) => (
                  <div key={draft.id} className={styles.item}>
                    <video
                      className={styles.previewVideo}
                      src={draft.previewSrc}
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="metadata"
                    />
                    <input
                      className={styles.input}
                      value={draft.title}
                      onChange={(e) => updateDraft(draft.id, { title: e.target.value })}
                      placeholder="Timeline name"
                    />
                    <div className={styles.row}>
                      {(() => {
                        const regionOptions = regionsByCountryCode[draft.location.countryCode] ?? [];
                        const regionLoaded = Boolean(draft.location.countryCode) && Boolean(regionsByCountryCode[draft.location.countryCode]);
                        const allowCountryOnly = regionLoaded && regionOptions.length === 0;
                        return (
                      <>
                      <select
                        className={styles.input}
                        value={draft.location.countryCode}
                        onChange={(e) => {
                          const countryCode = e.target.value;
                          const selectedCountry = countries.find((country) => country.code === countryCode);
                          void loadRegionsForCountry(countryCode);
                          updateDraft(draft.id, {
                            location: {
                              ...draft.location,
                              countryCode,
                              country: selectedCountry?.name ?? '',
                              stateOrRegionCode: '',
                              stateOrRegion: '',
                            },
                          });
                        }}
                      >
                        <option value="">Country *</option>
                        {countries.map((country) => (
                          <option key={country.code} value={country.code}>
                            {country.name}
                          </option>
                        ))}
                      </select>
                      <select
                        className={styles.input}
                        value={draft.location.stateOrRegionCode}
                        disabled={!draft.location.countryCode}
                        onChange={(e) => {
                          const stateOrRegionCode = e.target.value;
                          const selectedRegion = (regionsByCountryCode[draft.location.countryCode] ?? []).find(
                            (region) => region.code === stateOrRegionCode
                          );
                          if (stateOrRegionCode) {
                            void loadCityCountForRegion(draft.location.countryCode, stateOrRegionCode);
                          }
                          updateDraft(draft.id, {
                            location: {
                              ...draft.location,
                              stateOrRegionCode,
                              stateOrRegion: selectedRegion?.name ?? '',
                            },
                          });
                        }}
                      >
                        <option value="">
                          {allowCountryOnly ? 'Leave empty (country only)' : 'State / Province / Region *'}
                        </option>
                        {regionOptions.map((region) => (
                          <option key={region.code} value={region.code}>
                            {region.name}
                          </option>
                        ))}
                      </select>
                      </>
                        );
                      })()}
                    </div>

                    {!!draft.location.countryCode && (
                      <div className={styles.advancedActions}>
                        <button
                          type="button"
                          className={styles.advancedToggle}
                          onClick={() =>
                            updateDraft(draft.id, {
                              showAdvancedLocation: !draft.showAdvancedLocation,
                            })
                          }
                        >
                          Advanced location (optional) {draft.showAdvancedLocation ? '−' : '+'}
                        </button>
                        {drafts.length > 1 && (
                          <button
                            type="button"
                            className={styles.applyAllBtn}
                            onClick={() => applyCountryRegionToAll(draft)}
                          >
                            apply to all
                          </button>
                        )}
                      </div>
                    )}

                    {!!draft.location.countryCode && !!draft.location.stateOrRegionCode && (
                      <p className={styles.helper}>
                        {cityCountByRegionKey[`${draft.location.countryCode}:${draft.location.stateOrRegionCode}`] ??
                          'Loading'}{' '}
                        cities indexed for this region.
                      </p>
                    )}

                    {draft.showAdvancedLocation && (
                      <div className={styles.row}>
                        <input
                          className={styles.input}
                          value={draft.location.lat}
                          onChange={(e) =>
                            updateDraft(draft.id, { location: { ...draft.location, lat: e.target.value } })
                          }
                          placeholder="Latitude (optional)"
                        />
                        <input
                          className={styles.input}
                          value={draft.location.lng}
                          onChange={(e) =>
                            updateDraft(draft.id, { location: { ...draft.location, lng: e.target.value } })
                          }
                          placeholder="Longitude (optional)"
                        />
                      </div>
                    )}

                    <div className={styles.row}>
                      <select
                        className={styles.input}
                        value={draft.aspectRatio}
                        onChange={(e) => updateDraft(draft.id, { aspectRatio: e.target.value as VideoAspectRatio })}
                      >
                        <option value="16:9">16:9</option>
                        <option value="5:4">5:4</option>
                        <option value="4:5">4:5</option>
                        <option value="9:16">9:16</option>
                      </select>
                      <div />
                    </div>
                    <textarea
                      className={styles.textarea}
                      value={draft.notes}
                      onChange={(e) => updateDraft(draft.id, { notes: e.target.value })}
                      placeholder="Notes (optional)"
                    />
                    {ownerMode && (
                      <>
                        <input
                          className={styles.input}
                          value={draft.serverLocalPath}
                          onChange={(e) => updateDraft(draft.id, { serverLocalPath: e.target.value })}
                          placeholder="Absolute path on server (required) e.g. /Users/you/Videos/clip.mp4"
                        />
                        <input
                          className={styles.input}
                          value={draft.city}
                          onChange={(e) => updateDraft(draft.id, { city: e.target.value })}
                          placeholder="City (optional)"
                        />
                        <input
                          className={styles.input}
                          value={draft.tags}
                          onChange={(e) => updateDraft(draft.id, { tags: e.target.value })}
                          placeholder="Tags, comma-separated (optional)"
                        />
                      </>
                    )}
                  </div>
                ))}
              </div>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  onClick={closeModal}
                >
                  Cancel
                </button>
                <button type="button" className={styles.addBtn} onClick={submit} disabled={!canSubmit || saving}>
                  {saving ? 'Saving…' : ownerMode ? 'Save to portfolio' : 'Save videos'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className={styles.panel}>
      <button className={styles.addBtn} onClick={pickFiles} type="button">
        + Add Video
      </button>
      <button className={styles.secondaryBtn} onClick={pickFolder} type="button">
        Pick Folder
      </button>
      {error && <p className={styles.error}>{error}</p>}
      {modal}
    </div>
  );
}
