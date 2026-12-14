/**
 * IndexedDB Offline Queue for Field Inspector PWA
 * Stores field inspections locally when network is unavailable (or simulated offline)
 * and automatically syncs them when connectivity returns.
 */

export interface OfflineInspectionPayload {
  local_id: string;
  zone_id: string;
  zone_name: string;
  usage: 'سكني' | 'تجاري' | 'إداري' | 'صناعي' | 'فندقي' | 'أراضي';
  property_type: string;
  area_m2: number;
  floor: number;
  rooms: number;
  finishing: string;
  view_type: string;
  year_built: number;
  utilities: string;
  structural_state: string;
  price_total: number;
  monthly_rent: number | null;
  lng: number;
  lat: number;
  inspector_notes: string;
  photos: string[];
  image_hash?: string;
  cv_finishing_class?: string;
  offline_captured_at: string;
}

const DB_NAME = 're01_inspector_offline_db';
const STORE_NAME = 'pending_inspections';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'local_id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineInspection(item: OfflineInspectionPayload): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOfflineInspections(): Promise<OfflineInspectionPayload[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as OfflineInspectionPayload[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function removeOfflineInspection(localId: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(localId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
