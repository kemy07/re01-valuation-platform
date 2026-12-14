import type { DatabaseSync } from 'node:sqlite';
import type { WebSocket } from 'ws';
import type { SettingItem } from './db/seed.ts';
import { type PropertyRecord, type TrainedAvmBundle, trainAvmOnDataset } from './engine/avm.ts';

export interface ActiveSettingsBundle {
  version: number;
  created_by: string;
  reason: string;
  created_at: string;
  config: Record<string, SettingItem>;
}

const wsClients = new Set<WebSocket>();
let cachedAvm: TrainedAvmBundle | null = null;

export function registerWsClient(ws: WebSocket): void {
  wsClients.add(ws);
  ws.on('close', () => wsClients.delete(ws));
}

export function broadcastEvent(eventType: string, payload: Record<string, unknown>): void {
  const msg = JSON.stringify({
    type: eventType,
    timestamp: new Date().toISOString(),
    payload,
  });
  for (const client of wsClients) {
    if (client.readyState === 1) {
      client.send(msg);
    }
  }
}

export function getActiveSettings(db: DatabaseSync): ActiveSettingsBundle {
  const row = db
    .prepare('SELECT * FROM settings_versions WHERE is_active = 1 ORDER BY version DESC LIMIT 1')
    .get() as {
    version: number;
    created_by: string;
    reason: string;
    created_at: string;
    config_json: string;
  };

  return {
    version: row.version,
    created_by: row.created_by,
    reason: row.reason,
    created_at: row.created_at,
    config: JSON.parse(row.config_json) as Record<string, SettingItem>,
  };
}

export function getAllProperties(db: DatabaseSync): PropertyRecord[] {
  return db
    .prepare('SELECT * FROM properties ORDER BY recorded_date DESC, id DESC')
    .all() as unknown as PropertyRecord[];
}

export function getAvmBundle(db: DatabaseSync, forceRetrain = false): TrainedAvmBundle {
  if (!cachedAvm || forceRetrain) {
    const props = getAllProperties(db);
    cachedAvm = trainAvmOnDataset(props);
  }
  return cachedAvm;
}
