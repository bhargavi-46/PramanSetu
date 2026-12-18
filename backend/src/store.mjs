// One store interface, two backends:
//  - DynamoDB (single table, pk = TYPE#id) when TABLE_NAME is set, as on AWS Lambda
//  - in-memory maps for local development
import { DISTRICTS, seedCases } from './seed.mjs';

const TABLE = process.env.TABLE_NAME;
export const storeMode = TABLE ? 'dynamodb' : 'memory';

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

const mem = { CASE: new Map(), DISTRICT: new Map(), CLAIM: new Map() };

async function list(type) {
  if (!TABLE) return [...mem[type].values()].map((x) => structuredClone(x));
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
    const v = mem[type].get(id);
    return v ? structuredClone(v) : null;
  }
  const { GetCommand } = await import('@aws-sdk/lib-dynamodb');
  const r = await (await client()).send(new GetCommand({ TableName: TABLE, Key: { pk: `${type}#${id}` } }));
  if (!r.Item) return null;
  const { pk, ...rest } = r.Item;
  return rest;
}

async function put(type, item) {
  if (!TABLE) {
    mem[type].set(item.id, structuredClone(item));
    return item;
  }
  const { PutCommand } = await import('@aws-sdk/lib-dynamodb');
  await (await client()).send(new PutCommand({ TableName: TABLE, Item: { pk: `${type}#${item.id}`, ...item } }));
  return item;
}

async function remove(type, id) {
  if (!TABLE) return void mem[type].delete(id);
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

  async ensureSeeded() {
    const districts = await list('DISTRICT');
    if (districts.length) return false;
    await this.reset();
    return true;
  },

  async reset() {
    for (const type of ['CASE', 'DISTRICT', 'CLAIM']) {
      for (const item of await list(type)) await remove(type, item.id);
    }
    for (const d of DISTRICTS) await put('DISTRICT', { ...d, source: 'seed', updatedAt: new Date().toISOString() });
    for (const c of seedCases()) await put('CASE', c);
  },
};
