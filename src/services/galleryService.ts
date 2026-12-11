import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import {
  getDb,
  getFirebaseStorage,
  getFirebaseStorageCandidates,
} from '../config/firebaseConfig';
import { normalizeUtf8Text } from './invitationService';

export type GalleryMediaType = 'image' | 'video';

export interface GalleryMediaItem {
  id: string;
  type: GalleryMediaType;
  url: string;
  storagePath?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploaderName: string;
  caption?: string;
  createdAt: string;
}

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

const LOCAL_IDB_NAME = 'cg_gallery_db_v1';
const LOCAL_IDB_STORE = 'media';
const LOCAL_CHANNEL_NAME = 'cg_gallery_channel_v1';
const LOCAL_EVENT_NAME = 'cg-gallery-local-updated';

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'heic',
  'heif',
  'avif',
]);
const VIDEO_EXTENSIONS = new Set(['mp4', 'mov', 'webm', 'm4v', '3gp']);

interface LocalStoredMediaRecord {
  id: string;
  type: GalleryMediaType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploaderName: string;
  caption?: string;
  createdAt: string;
  blob: Blob;
}

// Cache object URLs by item id to avoid thumbnail flicker across re-renders
const localObjectUrlCache = new Map<string, string>();
let cachedWorkingBucket: string | null = null;

/**
 * Detects whether a File is a supported image or video based on MIME type or extension.
 */
export function detectMediaType(file: File): GalleryMediaType | null {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (VIDEO_EXTENSIONS.has(ext)) return 'video';

  return null;
}

/**
 * Formats byte size into human-readable Spanish KB/MB text.
 */
export function formatMediaFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sanitizeFileName(name: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean.slice(-80) || 'recuerdo';
}

function sortByNewest(items: GalleryMediaItem[]): GalleryMediaItem[] {
  return [...items].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
}

function getFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    return String((err as { code?: unknown }).code || '');
  }
  return '';
}

function translateFirebaseGalleryError(
  err: unknown,
  context?: { mediaType?: GalleryMediaType }
): string {
  const code = getFirebaseErrorCode(err);
  const msg = err instanceof Error ? err.message : String(err || '');

  console.error('[Gallery Firebase Error]', {
    code,
    msg,
    customData:
      err && typeof err === 'object' && 'customData' in err
        ? (err as { customData?: unknown }).customData
        : undefined,
  });

  if (
    code.includes('storage/unauthorized') ||
    code.includes('permission-denied') ||
    msg.includes('Missing or insufficient permissions')
  ) {
    return 'Permisos insuficientes en Firebase. Publica las reglas de firestore.rules (colección gallery_media) y storage.rules (carpeta gallery/) en Firebase Console.';
  }

  if (
    code.includes('storage/unknown') ||
    code.includes('storage/bucket-not-found') ||
    code.includes('storage/no-default-bucket') ||
    code.includes('storage/retry-limit-exceeded')
  ) {
    return context?.mediaType === 'video'
      ? 'Firebase Storage aún no está activado o no tiene reglas publicadas para videos. En Firebase Console ve a Compilación → Storage → Comenzar y publica las reglas de storage.rules.'
      : 'Firebase Storage devolvió un error de conexión/bucket (storage/unknown). Activa Storage en Firebase Console (Compilación → Storage → Comenzar) y publica storage.rules.';
  }

  return msg || 'No se pudo completar la operación en la galería.';
}

/**
 * Compresses an image file in the browser into a JPEG/original data URL below ~800 KB
 * so photos can be saved directly in Firestore (`gallery_media`) if Storage isn't enabled yet.
 */
async function compressImageToFirestoreDataUrl(file: File): Promise<string> {
  const MAX_DATA_URL_LENGTH = 800_000;

  if (
    file.size <= 520_000 &&
    ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'].includes(
      (file.type || '').toLowerCase()
    )
  ) {
    const directDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () =>
        reject(new Error('No se pudo leer la foto seleccionada.'));
      reader.readAsDataURL(file);
    });
    if (directDataUrl && directDataUrl.length <= MAX_DATA_URL_LENGTH) {
      return directDataUrl;
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new Error(
            'Este formato de foto no pudo procesarse en el navegador; activa Firebase Storage para subirlo sin compresión.'
          )
        );
      el.src = objectUrl;
    });

    const attempts: Array<{ maxDim: number; quality: number }> = [
      { maxDim: 1440, quality: 0.8 },
      { maxDim: 1200, quality: 0.72 },
      { maxDim: 960, quality: 0.65 },
      { maxDim: 760, quality: 0.55 },
    ];

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el compresor de imágenes.');
    }

    for (const { maxDim, quality } of attempts) {
      const longest = Math.max(img.width, img.height, 1);
      const scale = longest > maxDim ? maxDim / longest : 1;
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const candidateUrl = canvas.toDataURL('image/jpeg', quality);
      if (candidateUrl.length <= MAX_DATA_URL_LENGTH) {
        return candidateUrl;
      }
    }

    return canvas.toDataURL('image/jpeg', 0.45);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function openLocalGalleryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible en este navegador.'));
      return;
    }
    const req = indexedDB.open(LOCAL_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(LOCAL_IDB_STORE)) {
        db.createObjectStore(LOCAL_IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error('Error al abrir la base local de fotos.'));
  });
}

async function getAllLocalMedia(): Promise<GalleryMediaItem[]> {
  const db = await openLocalGalleryDb();
  const records = await new Promise<LocalStoredMediaRecord[]>(
    (resolve, reject) => {
      const tx = db.transaction(LOCAL_IDB_STORE, 'readonly');
      const store = tx.objectStore(LOCAL_IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () =>
        resolve((req.result as LocalStoredMediaRecord[]) || []);
      req.onerror = () =>
        reject(req.error || new Error('Error al leer recuerdos locales.'));
    }
  );
  db.close();

  const validIds = new Set<string>();
  const mapped: GalleryMediaItem[] = records.map((rec) => {
    validIds.add(rec.id);
    let url = localObjectUrlCache.get(rec.id);
    if (!url) {
      url = URL.createObjectURL(rec.blob);
      localObjectUrlCache.set(rec.id, url);
    }
    return {
      id: rec.id,
      type: rec.type,
      url,
      fileName: rec.fileName,
      mimeType: rec.mimeType,
      sizeBytes: rec.sizeBytes,
      uploaderName: rec.uploaderName,
      caption: rec.caption,
      createdAt: rec.createdAt,
    };
  });

  // Revoke any stale cached object URLs no longer in IndexedDB
  for (const [id, url] of localObjectUrlCache.entries()) {
    if (!validIds.has(id)) {
      URL.revokeObjectURL(url);
      localObjectUrlCache.delete(id);
    }
  }

  return sortByNewest(mapped);
}

async function putLocalMedia(record: LocalStoredMediaRecord): Promise<void> {
  const db = await openLocalGalleryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(LOCAL_IDB_STORE, 'readwrite');
    tx.objectStore(LOCAL_IDB_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error || new Error('Error al guardar el archivo en local.'));
  });
  db.close();
}

async function removeLocalMedia(id: string): Promise<void> {
  const db = await openLocalGalleryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(LOCAL_IDB_STORE, 'readwrite');
    tx.objectStore(LOCAL_IDB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error || new Error('Error al eliminar el archivo local.'));
  });
  db.close();

  const cachedUrl = localObjectUrlCache.get(id);
  if (cachedUrl) {
    URL.revokeObjectURL(cachedUrl);
    localObjectUrlCache.delete(id);
  }
}

function notifyLocalGalleryUpdate() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOCAL_EVENT_NAME));
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(LOCAL_CHANNEL_NAME);
      ch.postMessage({ updatedAt: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
}

/**
 * Validates and uploads a photo or video to Firebase Storage + Firestore,
 * or IndexedDB when Firebase is not yet configured.
 */
export async function uploadGalleryMedia(params: {
  file: File;
  uploaderName: string;
  caption?: string;
  onProgress?: (percent: number) => void;
}): Promise<GalleryMediaItem> {
  const { file, uploaderName, caption, onProgress } = params;
  const mediaType = detectMediaType(file);
  if (!mediaType) {
    throw new Error(
      `El archivo "${file.name}" no es una foto o video compatible.`
    );
  }

  if (mediaType === 'image' && file.size > MAX_IMAGE_BYTES) {
    throw new Error(
      `La foto "${file.name}" supera el máximo permitido de 25 MB.`
    );
  }

  if (mediaType === 'video' && file.size > MAX_VIDEO_BYTES) {
    throw new Error(
      `El video "${file.name}" supera el máximo permitido de 100 MB.`
    );
  }

  const cleanUploader =
    normalizeUtf8Text(uploaderName).trim() || 'Invitado especial';
  const cleanCaption = caption ? normalizeUtf8Text(caption).trim() : '';
  const safeName = sanitizeFileName(file.name);
  const id = `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = new Date().toISOString();
  const mimeType =
    file.type || (mediaType === 'video' ? 'video/mp4' : 'image/jpeg');

  const db = getDb();

  if (db) {
    const rawCandidates = getFirebaseStorageCandidates();
    const candidates = cachedWorkingBucket
      ? [
          ...rawCandidates.filter((c) => c.bucket === cachedWorkingBucket),
          ...rawCandidates.filter((c) => c.bucket !== cachedWorkingBucket),
        ]
      : rawCandidates;

    const storagePath = `gallery/${id}_${safeName}`;
    let lastStorageError: unknown = null;

    for (const candidate of candidates) {
      const storageRef = ref(candidate.storage, storagePath);
      try {
        const uploadTask = uploadBytesResumable(storageRef, file, {
          contentType: mimeType,
        });

        await new Promise<void>((resolve, reject) => {
          uploadTask.on(
            'state_changed',
            (snapshot) => {
              if (snapshot.totalBytes > 0) {
                const pct = Math.min(
                  95,
                  Math.round(
                    (snapshot.bytesTransferred / snapshot.totalBytes) * 100
                  )
                );
                onProgress?.(pct);
              }
            },
            (err) => reject(err),
            () => resolve()
          );
        });

        const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
        cachedWorkingBucket = candidate.bucket;

        const item: GalleryMediaItem = {
          id,
          type: mediaType,
          url: downloadUrl,
          storagePath,
          fileName: file.name,
          mimeType,
          sizeBytes: file.size,
          uploaderName: cleanUploader,
          ...(cleanCaption ? { caption: cleanCaption } : {}),
          createdAt,
        };

        await setDoc(doc(db, 'gallery_media', id), item);
        onProgress?.(100);
        return item;
      } catch (err) {
        lastStorageError = err;
        const code = getFirebaseErrorCode(err);
        if (code.includes('storage/unauthorized')) {
          break;
        }
      }
    }

    // Automatic Firestore backup for photos when Firebase Storage bucket isn't active yet
    if (mediaType === 'image') {
      try {
        onProgress?.(45);
        const compressedUrl = await compressImageToFirestoreDataUrl(file);
        onProgress?.(85);
        const item: GalleryMediaItem = {
          id,
          type: 'image',
          url: compressedUrl,
          fileName: file.name,
          mimeType: compressedUrl.startsWith('data:image/jpeg')
            ? 'image/jpeg'
            : mimeType,
          sizeBytes: file.size,
          uploaderName: cleanUploader,
          ...(cleanCaption ? { caption: cleanCaption } : {}),
          createdAt,
        };

        await setDoc(doc(db, 'gallery_media', id), item);
        onProgress?.(100);
        return item;
      } catch (firestoreErr) {
        throw new Error(
          translateFirebaseGalleryError(firestoreErr, { mediaType })
        );
      }
    }

    throw new Error(
      translateFirebaseGalleryError(
        lastStorageError || new Error('storage/unknown'),
        { mediaType }
      )
    );
  }

  // Local fallback with IndexedDB (persists across reloads and works in offline/demo mode)
  const localRecord: LocalStoredMediaRecord = {
    id,
    type: mediaType,
    fileName: file.name,
    mimeType,
    sizeBytes: file.size,
    uploaderName: cleanUploader,
    ...(cleanCaption ? { caption: cleanCaption } : {}),
    createdAt,
    blob: file,
  };

  await putLocalMedia(localRecord);
  onProgress?.(100);
  notifyLocalGalleryUpdate();

  let url = localObjectUrlCache.get(id);
  if (!url) {
    url = URL.createObjectURL(file);
    localObjectUrlCache.set(id, url);
  }

  return {
    id,
    type: mediaType,
    url,
    fileName: file.name,
    mimeType,
    sizeBytes: file.size,
    uploaderName: cleanUploader,
    ...(cleanCaption ? { caption: cleanCaption } : {}),
    createdAt,
  };
}

/**
 * Real-time subscription to all uploaded photos and videos (Firestore or local IndexedDB).
 */
export function subscribeToGalleryMedia(
  callback: (items: GalleryMediaItem[], loading: boolean, error?: string) => void
): () => void {
  const db = getDb();

  if (db) {
    return onSnapshot(
      collection(db, 'gallery_media'),
      (snap) => {
        const items: GalleryMediaItem[] = snap.docs.map((d) => {
          const data = d.data() as GalleryMediaItem;
          return {
            ...data,
            id: data.id || d.id,
            uploaderName: normalizeUtf8Text(data.uploaderName || 'Invitado'),
            caption: data.caption
              ? normalizeUtf8Text(data.caption)
              : undefined,
          };
        });
        callback(sortByNewest(items), false);
      },
      (err) => {
        callback([], false, translateFirebaseGalleryError(err));
      }
    );
  }

  let disposed = false;
  const refreshLocal = () => {
    void getAllLocalMedia()
      .then((items) => {
        if (!disposed) callback(items, false);
      })
      .catch((err) => {
        if (!disposed) {
          callback(
            [],
            false,
            err instanceof Error
              ? err.message
              : 'No se pudo cargar la galería local.'
          );
        }
      });
  };

  refreshLocal();

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(LOCAL_CHANNEL_NAME);
      channel.onmessage = () => refreshLocal();
    }
  } catch {
    channel = null;
  }

  window.addEventListener(LOCAL_EVENT_NAME, refreshLocal);

  return () => {
    disposed = true;
    window.removeEventListener(LOCAL_EVENT_NAME, refreshLocal);
    channel?.close();
  };
}

/**
 * Deletes a photo or video from Firestore + Firebase Storage (or local IndexedDB).
 */
export async function deleteGalleryMedia(
  item: GalleryMediaItem
): Promise<void> {
  const db = getDb();
  const storage = getFirebaseStorage(cachedWorkingBucket || undefined);

  if (db) {
    try {
      await deleteDoc(doc(db, 'gallery_media', item.id));
      if (storage && item.storagePath) {
        try {
          await deleteObject(ref(storage, item.storagePath));
        } catch (storageErr: unknown) {
          const code = getFirebaseErrorCode(storageErr);
          if (
            !code.includes('storage/object-not-found') &&
            !code.includes('storage/unknown')
          ) {
            throw storageErr;
          }
        }
      }
      return;
    } catch (err) {
      throw new Error(
        translateFirebaseGalleryError(err, { mediaType: item.type })
      );
    }
  }

  await removeLocalMedia(item.id);
  notifyLocalGalleryUpdate();
}
