import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  EyeOff,
  Film,
  Image as ImageIcon,
  Lock,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { invitationConfig } from '../config/invitationConfig';
import {
  GlobalInvitationSettings,
  initializeFirestoreSettings,
  resolveEventDetails,
  subscribeToGlobalSettings,
} from '../services/invitationService';
import {
  GalleryMediaItem,
  GalleryMediaType,
  detectMediaType,
  formatMediaFileSize,
  subscribeToGalleryMedia,
  uploadGalleryMedia,
} from '../services/galleryService';

interface QueuedFile {
  id: string;
  file: File;
  type: GalleryMediaType;
  previewUrl: string;
  progress: number;
  status: 'pending' | 'uploading' | 'done' | 'error';
  errorMsg?: string;
}

const UPLOADER_STORAGE_KEY = 'cg_gallery_uploader_name_v1';

function formatGalleryTimestamp(iso: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('es-GT', {
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export const PublicGalleryPage: React.FC = () => {
  const [settings, setSettings] = useState<GlobalInvitationSettings>({
    dashboardPin: '2026',
    rsvpDeadline: '2026-11-25T23:59',
    galleryEnabled: true,
    galleryPublicViewEnabled: true,
    galleryUploadsEnabled: true,
    updatedAt: '',
  });
  const [settingsLoading, setSettingsLoading] = useState(true);

  const [mediaItems, setMediaItems] = useState<GalleryMediaItem[]>([]);
  const [mediaLoading, setMediaLoading] = useState(true);
  const [mediaError, setMediaError] = useState('');

  const [uploaderName, setUploaderName] = useState<string>(() => {
    try {
      return localStorage.getItem(UPLOADER_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [caption, setCaption] = useState('');
  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingBatch, setUploadingBatch] = useState(false);
  const [uploadBanner, setUploadBanner] = useState('');
  const [uploadError, setUploadError] = useState('');

  const [activeFilter, setActiveFilter] = useState<'all' | 'image' | 'video'>(
    'all'
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const queuedFilesRef = useRef<QueuedFile[]>([]);
  queuedFilesRef.current = queuedFiles;

  useEffect(() => {
    void initializeFirestoreSettings();

    const unsubSettings = subscribeToGlobalSettings((nextSettings, loading) => {
      setSettings(nextSettings);
      setSettingsLoading(loading);
    });

    const unsubMedia = subscribeToGalleryMedia((items, loading, err) => {
      setMediaItems(items);
      setMediaLoading(loading);
      setMediaError(err || '');
    });

    return () => {
      unsubSettings();
      unsubMedia();
    };
  }, []);

  // Revoke any remaining preview URLs when leaving the page
  useEffect(() => {
    return () => {
      queuedFilesRef.current.forEach((qf) => URL.revokeObjectURL(qf.previewUrl));
    };
  }, []);

  const eventInfo = useMemo(() => resolveEventDetails(settings), [settings]);
  const galleryEnabled = settings.galleryEnabled !== false;
  const publicViewEnabled = settings.galleryPublicViewEnabled !== false;
  const uploadsEnabled = settings.galleryUploadsEnabled !== false;

  const photoCount = useMemo(
    () => mediaItems.filter((item) => item.type === 'image').length,
    [mediaItems]
  );
  const videoCount = useMemo(
    () => mediaItems.filter((item) => item.type === 'video').length,
    [mediaItems]
  );

  const filteredItems = useMemo(() => {
    if (activeFilter === 'all') return mediaItems;
    return mediaItems.filter((item) => item.type === activeFilter);
  }, [mediaItems, activeFilter]);

  const lightboxItem =
    lightboxIndex !== null ? filteredItems[lightboxIndex] ?? null : null;

  useEffect(() => {
    if (lightboxIndex === null) return;
    if (lightboxIndex >= filteredItems.length) {
      setLightboxIndex(filteredItems.length > 0 ? filteredItems.length - 1 : null);
    }
  }, [filteredItems.length, lightboxIndex]);

  useEffect(() => {
    if (lightboxIndex === null || !publicViewEnabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight' && filteredItems.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredItems.length
        );
      } else if (e.key === 'ArrowLeft' && filteredItems.length > 1) {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + filteredItems.length) % filteredItems.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, filteredItems.length, publicViewEnabled]);

  const handleUploaderChange = (value: string) => {
    setUploaderName(value);
    try {
      localStorage.setItem(UPLOADER_STORAGE_KEY, value);
    } catch {
      // Ignore storage error
    }
  };

  const enqueueSelectedFiles = (fileList: FileList | File[]) => {
    setUploadBanner('');
    setUploadError('');

    const rejected: string[] = [];
    const additions: QueuedFile[] = [];

    Array.from(fileList).forEach((file) => {
      const detected = detectMediaType(file);
      if (!detected) {
        rejected.push(file.name);
        return;
      }
      additions.push({
        id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        type: detected,
        previewUrl: URL.createObjectURL(file),
        progress: 0,
        status: 'pending',
      });
    });

    if (rejected.length > 0) {
      setUploadError(
        `Algunos archivos no son fotos o videos compatibles: ${rejected.join(', ')}`
      );
    }

    if (additions.length > 0) {
      setQueuedFiles((prev) => [...prev, ...additions]);
    }
  };

  const handleRemoveQueuedFile = (id: string) => {
    if (uploadingBatch) return;
    setQueuedFiles((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((q) => q.id !== id);
    });
  };

  const handleClearQueue = () => {
    if (uploadingBatch) return;
    queuedFiles.forEach((qf) => URL.revokeObjectURL(qf.previewUrl));
    setQueuedFiles([]);
  };

  const handleUploadAll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadsEnabled || queuedFiles.length === 0 || uploadingBatch) return;

    setUploadingBatch(true);
    setUploadBanner('');
    setUploadError('');

    let successCount = 0;
    const failedIds = new Set<string>();
    let firstError = '';

    for (const item of queuedFiles) {
      if (item.status === 'done') {
        successCount += 1;
        continue;
      }

      setQueuedFiles((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, status: 'uploading', progress: 5, errorMsg: undefined }
            : q
        )
      );

      try {
        await uploadGalleryMedia({
          file: item.file,
          uploaderName: uploaderName.trim() || 'Invitado especial',
          caption: caption.trim() || undefined,
          onProgress: (percent) => {
            setQueuedFiles((prev) =>
              prev.map((q) =>
                q.id === item.id ? { ...q, progress: percent } : q
              )
            );
          },
        });

        successCount += 1;
        setQueuedFiles((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'done', progress: 100 } : q
          )
        );
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Error al subir archivo.';
        if (!firstError) firstError = message;
        failedIds.add(item.id);
        setQueuedFiles((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: 'error', errorMsg: message }
              : q
          )
        );
      }
    }

    // Remove successfully uploaded previews from the queue while keeping failed ones visible
    setQueuedFiles((prev) => {
      prev.forEach((q) => {
        if (!failedIds.has(q.id)) {
          URL.revokeObjectURL(q.previewUrl);
        }
      });
      return prev.filter((q) => failedIds.has(q.id));
    });

    if (successCount > 0) {
      setCaption('');
      setUploadBanner(
        successCount === 1
          ? '¡Tu recuerdo se guardó correctamente! Gracias por compartir este momento con Christopher Gabriel.'
          : `¡Se guardaron ${successCount} recuerdos correctamente! Gracias por compartirlos.`
      );
    }

    if (firstError) {
      setUploadError(firstError);
    }

    setUploadingBatch(false);
  };

  if (settingsLoading) {
    return (
      <div className="storybook-loader" role="status">
        <div className="loader-star">✦</div>
        <p>Abriendo el álbum de estrellas de Christopher Gabriel...</p>
      </div>
    );
  }

  if (!galleryEnabled) {
    return (
      <div className="notfound-screen">
        <div className="notfound-card">
          <div className="notfound-badge">
            <Sparkles size={13} />
            <span>{invitationConfig.projectTitle}</span>
          </div>
          <div className="notfound-icon-circle">
            <Lock size={28} />
          </div>
          <h1 className="notfound-title">Álbum en preparación</h1>
          <p className="notfound-subtitle">
            {invitationConfig.protagonistName} • {eventInfo.eventDate}
          </p>
          <p className="notfound-description">
            Los papás de Christopher Gabriel aún no han abierto el álbum público
            de fotos y videos, o lo han cerrado temporalmente. ¡Vuelve pronto
            para compartir tus recuerdos!
          </p>
          <p className="notfound-quote">“{invitationConfig.closingQuote}”</p>
        </div>
      </div>
    );
  }

  return (
    <div className="public-gallery-page">
      <div className="public-gallery-container">
        {/* Header Hero */}
        <header className="public-gallery-header">
          <span className="gallery-kicker">
            <Sparkles size={14} />
            <span>Álbum de Recuerdos • {invitationConfig.projectTitle}</span>
          </span>
          <h1>{invitationConfig.protagonistName}</h1>
          <p className="gallery-subtitle">
            {invitationConfig.eventTitle} • {eventInfo.eventDate}
          </p>

          <div className="gallery-header-stats">
            {publicViewEnabled ? (
              <>
                <span className="gallery-stat-pill">
                  <ImageIcon size={14} />
                  <span>{photoCount} fotos</span>
                </span>
                <span className="gallery-stat-pill">
                  <Film size={14} />
                  <span>{videoCount} videos</span>
                </span>
              </>
            ) : (
              <span className="gallery-stat-pill is-private">
                <EyeOff size={14} />
                <span>Vista pública pausada • Modo entrega privada</span>
              </span>
            )}
          </div>
        </header>

        {/* Upload Section */}
        <section className="gallery-upload-card">
          <div className="gallery-section-head">
            <div>
              <h2>
                <Camera size={19} /> Comparte tus fotos y videos
              </h2>
              <p>
                Sube los momentos especiales del bautizo y primer añito para que
                formen parte del recuerdo de Christopher Gabriel.
              </p>
            </div>
          </div>

          {!uploadsEnabled ? (
            <div className="gallery-paused-box">
              <Lock size={18} />
              <div>
                <strong>Subida de archivos pausada temporalmente</strong>
                <p>
                  En este momento no se están recibiendo nuevas fotos o videos,
                  {publicViewEnabled
                    ? ' pero puedes explorar todos los recuerdos compartidos abajo.'
                    : ' vuelve pronto para ver el álbum completo.'}
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleUploadAll} className="gallery-upload-form">
              <div className="form-row-2">
                <div className="form-group">
                  <label htmlFor="gallery-uploader-name">
                    Tu nombre o familia
                  </label>
                  <input
                    id="gallery-uploader-name"
                    type="text"
                    placeholder="Ej. Familia Pérez o Tía Sofía"
                    value={uploaderName}
                    onChange={(e) => handleUploaderChange(e.target.value)}
                    disabled={uploadingBatch}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="gallery-caption">
                    Mensaje o dedicatoria (opcional)
                  </label>
                  <input
                    id="gallery-caption"
                    type="text"
                    placeholder="Ej. ¡Feliz primer añito Christopher!"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    disabled={uploadingBatch}
                  />
                </div>
              </div>

              <div
                className={`gallery-dropzone ${isDragging ? 'is-dragging' : ''}`}
                onClick={() => !uploadingBatch && fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!uploadingBatch) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (!uploadingBatch && e.dataTransfer.files?.length) {
                    enqueueSelectedFiles(e.dataTransfer.files);
                  }
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  hidden
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      enqueueSelectedFiles(e.target.files);
                    }
                    e.target.value = '';
                  }}
                />
                <div className="gallery-dropzone-icon">
                  <Upload size={24} />
                </div>
                <strong>
                  Toca aquí para elegir fotos o videos (o arrástralos)
                </strong>
                <span>
                  Puedes seleccionar varios a la vez • Fotos hasta 25 MB y
                  videos hasta 100 MB
                </span>
              </div>

              {queuedFiles.length > 0 && (
                <div className="gallery-queue-wrapper">
                  <div className="gallery-queue-header">
                    <strong>
                      {queuedFiles.length}{' '}
                      {queuedFiles.length === 1
                        ? 'archivo seleccionado'
                        : 'archivos seleccionados'}
                    </strong>
                    {!uploadingBatch && (
                      <button
                        type="button"
                        className="btn-link-clear"
                        onClick={handleClearQueue}
                      >
                        Limpiar lista
                      </button>
                    )}
                  </div>

                  <ul className="gallery-queue-list">
                    {queuedFiles.map((qf) => (
                      <li key={qf.id} className="gallery-queue-item">
                        <div className="gallery-queue-thumb">
                          {qf.type === 'image' ? (
                            <img src={qf.previewUrl} alt={qf.file.name} />
                          ) : (
                            <video
                              src={qf.previewUrl}
                              muted
                              playsInline
                              preload="metadata"
                            />
                          )}
                        </div>
                        <div className="gallery-queue-meta">
                          <strong title={qf.file.name}>{qf.file.name}</strong>
                          <span>
                            {qf.type === 'image' ? 'Foto' : 'Video'} •{' '}
                            {formatMediaFileSize(qf.file.size)}
                          </span>
                          {(qf.status === 'uploading' || qf.progress > 0) && (
                            <div className="gallery-progress-bar">
                              <div
                                className="gallery-progress-fill"
                                style={{ width: `${qf.progress}%` }}
                              />
                            </div>
                          )}
                          {qf.errorMsg && (
                            <small className="gallery-queue-error">
                              {qf.errorMsg}
                            </small>
                          )}
                        </div>
                        {!uploadingBatch && (
                          <button
                            type="button"
                            className="btn-icon-remove-queue"
                            onClick={() => handleRemoveQueuedFile(qf.id)}
                            title="Quitar archivo"
                            aria-label={`Quitar ${qf.file.name}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>

                  <button
                    type="submit"
                    className="btn-primary-gold gallery-submit-btn"
                    disabled={uploadingBatch}
                  >
                    <Upload size={17} />
                    <span>
                      {uploadingBatch
                        ? 'Subiendo recuerdos...'
                        : `Subir ${queuedFiles.length} ${
                            queuedFiles.length === 1 ? 'recuerdo' : 'recuerdos'
                          }`}
                    </span>
                  </button>
                </div>
              )}

              {uploadBanner && (
                <p className="rsvp-alert is-success">{uploadBanner}</p>
              )}
              {uploadError && (
                <p className="rsvp-alert is-error">{uploadError}</p>
              )}
            </form>
          )}
        </section>

        {/* Live Public Gallery View OR Private Mode Notice */}
        {publicViewEnabled ? (
          <section className="gallery-feed-section">
            <div className="gallery-feed-toolbar">
              <div>
                <h2>Recuerdos compartidos</h2>
                <p>
                  Las fotos y videos aparecen aquí automáticamente en vivo.
                </p>
              </div>

              <div className="gallery-filter-row">
                <button
                  type="button"
                  className={`gallery-filter-btn ${
                    activeFilter === 'all' ? 'is-active' : ''
                  }`}
                  onClick={() => setActiveFilter('all')}
                >
                  Todos ({mediaItems.length})
                </button>
                <button
                  type="button"
                  className={`gallery-filter-btn ${
                    activeFilter === 'image' ? 'is-active' : ''
                  }`}
                  onClick={() => setActiveFilter('image')}
                >
                  Fotos ({photoCount})
                </button>
                <button
                  type="button"
                  className={`gallery-filter-btn ${
                    activeFilter === 'video' ? 'is-active' : ''
                  }`}
                  onClick={() => setActiveFilter('video')}
                >
                  Videos ({videoCount})
                </button>
              </div>
            </div>

            {mediaError && <p className="rsvp-alert is-error">{mediaError}</p>}

            {mediaLoading ? (
              <div className="gallery-empty-state">
                <Sparkles size={22} />
                <p>Cargando recuerdos compartidos...</p>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="gallery-empty-state">
                <Camera size={28} />
                <strong>Aún no hay recuerdos en esta vista</strong>
                <p>
                  ¡Sé el primero en compartir una foto o video de esta
                  celebración!
                </p>
              </div>
            ) : (
              <div className="gallery-media-grid">
                {filteredItems.map((item, idx) => (
                  <article
                    key={item.id}
                    className="gallery-media-card"
                    onClick={() => setLightboxIndex(idx)}
                  >
                    <div className="gallery-media-frame">
                      {item.type === 'image' ? (
                        <img
                          src={item.url}
                          alt={
                            item.caption ||
                            `Recuerdo compartido por ${item.uploaderName}`
                          }
                          loading="lazy"
                        />
                      ) : (
                        <>
                          <video
                            src={item.url}
                            muted
                            playsInline
                            preload="metadata"
                          />
                          <span className="gallery-video-badge">▶ Video</span>
                        </>
                      )}
                    </div>
                    <div className="gallery-media-footer">
                      <strong>{item.uploaderName}</strong>
                      {item.caption && (
                        <p className="gallery-media-caption">“{item.caption}”</p>
                      )}
                      {item.createdAt && (
                        <small>{formatGalleryTimestamp(item.createdAt)}</small>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="gallery-private-notice">
            <div className="gallery-private-icon">
              <EyeOff size={24} />
            </div>
            <h3>La visualización pública de fotos está desactivada</h3>
            <p>
              Puedes seguir enviando tus fotos y videos arriba: todos quedan
              guardados de forma privada para los papás de Christopher Gabriel.
              Cuando activen la galería pública, podrás verlos aquí mismo.
            </p>
          </section>
        )}
      </div>

      {/* Lightbox Modal */}
      {publicViewEnabled && lightboxItem && lightboxIndex !== null && (
        <div
          className="gallery-lightbox-backdrop"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="gallery-lightbox-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="gallery-lightbox-topbar">
              <div>
                <strong>{lightboxItem.uploaderName}</strong>
                {lightboxItem.createdAt && (
                  <small>
                    {formatGalleryTimestamp(lightboxItem.createdAt)}
                  </small>
                )}
              </div>
              <div className="gallery-lightbox-actions">
                <a
                  href={lightboxItem.url}
                  download={lightboxItem.fileName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-lightbox-action"
                  title="Descargar recuerdo"
                >
                  <Download size={16} />
                  <span>Descargar</span>
                </a>
                <button
                  type="button"
                  className="btn-lightbox-close"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Cerrar visor"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="gallery-lightbox-stage">
              {filteredItems.length > 1 && (
                <button
                  type="button"
                  className="btn-lightbox-nav is-prev"
                  onClick={() =>
                    setLightboxIndex(
                      (lightboxIndex - 1 + filteredItems.length) %
                        filteredItems.length
                    )
                  }
                  aria-label="Recuerdo anterior"
                >
                  <ChevronLeft size={24} />
                </button>
              )}

              {lightboxItem.type === 'image' ? (
                <img
                  src={lightboxItem.url}
                  alt={lightboxItem.caption || lightboxItem.fileName}
                />
              ) : (
                <video
                  key={lightboxItem.id}
                  src={lightboxItem.url}
                  controls
                  playsInline
                  autoPlay
                />
              )}

              {filteredItems.length > 1 && (
                <button
                  type="button"
                  className="btn-lightbox-nav is-next"
                  onClick={() =>
                    setLightboxIndex((lightboxIndex + 1) % filteredItems.length)
                  }
                  aria-label="Siguiente recuerdo"
                >
                  <ChevronRight size={24} />
                </button>
              )}
            </div>

            {lightboxItem.caption && (
              <p className="gallery-lightbox-caption">
                “{lightboxItem.caption}”
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
