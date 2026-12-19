// One store interface, three backends, picked by environment:
//  - dynamodb: single table (pk = TYPE#id) when TABLE_NAME is set, as on AWS Lambda
//  - file:     a JSON file (DATA_FILE, default backend/data/pramansetu.json) for local runs
//              and simple hosts. Survives page reloads and server restarts on the same disk.
//  - memory:   STORE=memory (tests), or Lambda without a table
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DISTRICTS, SEED_VERSION, seedCases } from './seed.mjs';

const TABLE = process.env.TABLE_NAME;
const here = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = process.env.DATA_FILE ?? join(here, '..', 'data', 'pramansetu.json');

export const storeMode = TABLE
  ? 'dynamodb'
  : process.env.STORE === 'memory' || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? 'memory'
    : 'file';

let ddb;
async function client() {
  if (!ddb) {
    const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb');
    const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb');
    ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
      marshallOptions: { removeUndefinedValues: true },
    });
  }
  return ddb;
}

// ---------- memory + file ----------
const TYPES = ['CASE', 'DISTRICT', 'CLAIM', 'META'];
let mem = null;

function loadLocal() {
  if (mem) return mem;
  mem = Object.fromEntries(TYPES.map((t) => [t, new Map()]));
  if (storeMode === 'file' && existsSync(DATA_FILE)) {
    try {
      const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
      for (const t of TYPES) for (const item of raw[t] ?? []) mem[t].set(item.id, item);
    } catch (e) {
      console.error('could not read data file, starting fresh', e.message);
    }
  }
  return mem;
}

function saveLocal() {
  if (storeMode !== 'file') return;
  mkdirSync(dirname(DATA_FILE), { recursive: true });
  const out = Object.fromEntries(TYPES.map((t) => [t, [...mem[t].values()]]));
  const tmp = `${DATA_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(out));
  renameSync(tmp, DATA_FILE);
}

// ---------- generic operations ----------
async function list(type) {
  if (!TABLE) return [...loadLocal()[type].values()].map((x) => structuredClone(x));
  const { ScanCommand } = await import('@aws-sdk/lib-dynamodb');
  const c = await client();
  const out = [];
  let ExclusiveStartKey;
  do {
    const r = await c.send(
      new ScanCommand({
        TableName: TABLE,
        FilterExpression: 'begins_with(pk, :p)',
        ExpressionAttributeValues: { ':p': `${type}#` },
        ExclusiveStartKey,
      }),
    );
    out.push(...(r.Items ?? []).map(({ pk, ...rest }) => rest));
    ExclusiveStartKey = r.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return out;
}

async function get(type, id) {
  if (!TABLE) {
    const v = loadLocal()[type].get(id);
    return v ? structuredClone(v) : null;
  }
  const { GetCommand } = await import('@aws-sdk/lib-dynamodb');
  const r = await (await client()).send(new GetCommand({ TableName: TABLE, Key: { pk: `${type}#${id}` } }));
  if (!r.Item) return null;
  const { pk, ...rest } = r.Item;
  return rest;
}

async function put(type, item, { batch = false } = {}) {
  if (!TABLE) {
    loadLocal()[type].set(item.id, structuredClone(item));
    if (!batch) saveLocal();
    return item;
  }
  const { PutCommand } = await import('@aws-sdk/lib-dynamodb');
  await (await client()).send(new PutCommand({ TableName: TABLE, Item: { pk: `${type}#${item.id}`, ...item } }));
  return item;
}

async function remove(type, id) {
  if (!TABLE) return void loadLocal()[type].delete(id);
  const { DeleteCommand } = await import('@aws-sdk/lib-dynamodb');
  await (await client()).send(new DeleteCommand({ TableName: TABLE, Key: { pk: `${type}#${id}` } }));
}

export const store = {
  listCases: () => list('CASE'),
  getCase: (id) => get('CASE', id),
  putCase: (c) => put('CASE', c),
  listDistricts: () => list('DISTRICT'),
  putDistrict: (d) => put('DISTRICT', d),
  listClaims: () => list('CLAIM'),
  putClaim: (c) => put('CLAIM', c),
  removeClaim: (id) => remove('CLAIM', id),

  // Seeds on first use, and re-seeds when the demo data model changes.
  async ensureSeeded() {
    const meta = await get('META', 'seed');
    if (meta?.version === SEED_VERSION) return false;
    await this.reset();
    return true;
  },

  async reset() {
    for (const type of ['CASE', 'DISTRICT', 'CLAIM']) {
      for (const item of await list(type)) await remove(type, item.id);
    }
    const now = new Date().toISOString();
    for (const d of DISTRICTS) await put('DISTRICT', { ...d, source: 'seed', updatedAt: now }, { batch: true });
    for (const c of seedCases()) await put('CASE', c, { batch: true });
    await put('META', { id: 'seed', version: SEED_VERSION, seededAt: now });
  },
};
