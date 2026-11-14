'use strict';
/*
 * Boot helper for the single-service n8n template on Railway.
 *
 *   node railway-n8n-boot.cjs wait-db     wait until Postgres answers a query (cold start)
 *   node railway-n8n-boot.cjs env         print shell-quoted `export` lines with checked values
 *   node railway-n8n-boot.cjs --self-test check bcryptjs and pg from the n8n install (Docker build)
 *
 * Values typed into Railway's deploy form must never stop the boot: an invalid value
 * falls back to the default with a warning in the log. A password that cannot be used
 * locks the owner login with a random password nobody knows (fail closed) and the log
 * says how to fix it.
 *
 * n8n creates/updates the owner from N8N_INSTANCE_OWNER_* before its HTTP server starts
 * (N8N_INSTANCE_OWNER_MANAGED_BY_ENV=true), so there is no setup page to claim. It only
 * accepts a bcrypt hash, so N8N_OWNER_PASSWORD is hashed here with the bcryptjs copy
 * n8n itself verifies logins with, at n8n's cost factor.
 */
const crypto = require('node:crypto');

const N8N_DIR = '/usr/local/lib/node_modules/n8n';
const ROUNDS = 10; // packages/cli/src/services/password.utility.ts
const HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/; // owner.instance-settings-loader.ts
const EMAIL_PATTERN = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,63}$/;
const DEFAULT_EMAIL = 'admin@example.com';
const DEFAULT_PORT = 5678;
const DEFAULT_TIMEZONE = 'Etc/UTC';
const NAME_MAX = 32; // user.first_name / last_name are varchar(32)
const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72; // bcrypt ignores everything after 72 bytes
const DB_WAIT_SECONDS = 600;
const DB_RETRY_MS = 3000;

const log = (msg) => process.stderr.write(`[railway-n8n] ${msg}\n`);
const warn = (msg) => log(`WARNING: ${msg}`);

function load(name) {
  return require(require.resolve(name, { paths: [N8N_DIR] }));
}

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function parseBool(raw, fallback, name) {
  const value = String(raw ?? '').trim().toLowerCase();
  if (value === '') return fallback;
  if (['true', '1', 'yes', 'on'].includes(value)) return true;
  if (['false', '0', 'no', 'off'].includes(value)) return false;
  warn(`${name}='${raw}' is not true/false; using ${fallback}`);
  return fallback;
}

function checkEmail(raw) {
  const email = String(raw ?? '').trim().toLowerCase();
  if (email.length <= 254 && EMAIL_PATTERN.test(email)) return email;
  warn(`N8N_INSTANCE_OWNER_EMAIL is empty or not a valid email address; the owner logs in as ${DEFAULT_EMAIL}. Set a valid address and redeploy to change it.`);
  return DEFAULT_EMAIL;
}

function checkName(raw, fallback, name) {
  const value = String(raw ?? '').trim();
  if (value === '') return fallback;
  if (value.length > NAME_MAX) {
    warn(`${name} is longer than ${NAME_MAX} characters; it was shortened`);
    return value.slice(0, NAME_MAX);
  }
  return value;
}

function checkPort(raw) {
  const port = Number(String(raw ?? '').trim());
  if (Number.isInteger(port) && port > 0 && port < 65536) return port;
  warn(`PORT='${raw}' is not a valid port; n8n listens on ${DEFAULT_PORT}`);
  return DEFAULT_PORT;
}

function checkTimezone(raw) {
  const zone = String(raw ?? '').trim();
  if (zone === '') return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone;
  } catch {
    warn(`GENERIC_TIMEZONE='${zone}' is not a known IANA timezone; using ${DEFAULT_TIMEZONE}`);
    return DEFAULT_TIMEZONE;
  }
}

function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) {
    return `shorter than ${PASSWORD_MIN} characters`;
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    return `longer than ${PASSWORD_MAX_BYTES} bytes (bcrypt limit)`;
  }
  return null;
}

function hashPassword(bcrypt, password) {
  const hash = bcrypt.hashSync(password, ROUNDS);
  if (!HASH_PATTERN.test(hash) || !bcrypt.compareSync(password, hash)) {
    throw new Error('bcryptjs returned a hash n8n would not accept');
  }
  return hash;
}

function ownerPasswordHash(env) {
  const given = String(env.N8N_INSTANCE_OWNER_PASSWORD_HASH ?? '').trim();
  if (given !== '') {
    if (HASH_PATTERN.test(given)) {
      log('owner password: using the pre-hashed N8N_INSTANCE_OWNER_PASSWORD_HASH');
      return given;
    }
    warn('N8N_INSTANCE_OWNER_PASSWORD_HASH is not a bcrypt hash; ignoring it and using N8N_OWNER_PASSWORD');
  }
  const bcrypt = load('bcryptjs');
  const problem = passwordProblem(env.N8N_OWNER_PASSWORD);
  if (problem === null) {
    log('owner password: N8N_OWNER_PASSWORD (hashed at boot)');
    return hashPassword(bcrypt, env.N8N_OWNER_PASSWORD);
  }
  warn(`N8N_OWNER_PASSWORD is ${problem}. The owner login is LOCKED with a random password until you set N8N_OWNER_PASSWORD to 8-72 characters on this service and redeploy.`);
  return hashPassword(bcrypt, crypto.randomBytes(32).toString('base64url'));
}

function buildEnv(env) {
  const out = {};
  out.N8N_PORT = checkPort(env.PORT || env.N8N_PORT || DEFAULT_PORT);
  out.GENERIC_TIMEZONE = checkTimezone(env.GENERIC_TIMEZONE);
  if (!String(env.N8N_ENCRYPTION_KEY ?? '').trim()) {
    warn('N8N_ENCRYPTION_KEY is empty: n8n generates a new key on every redeploy (no volume) and saved credentials become unreadable. Set a long random value and keep it.');
  }
  const managed = parseBool(env.N8N_INSTANCE_OWNER_MANAGED_BY_ENV, true, 'N8N_INSTANCE_OWNER_MANAGED_BY_ENV');
  out.N8N_INSTANCE_OWNER_MANAGED_BY_ENV = managed ? 'true' : 'false';
  if (!managed) {
    log('N8N_INSTANCE_OWNER_MANAGED_BY_ENV=false: the owner account is managed inside n8n');
    return out;
  }
  out.N8N_INSTANCE_OWNER_EMAIL = checkEmail(env.N8N_INSTANCE_OWNER_EMAIL);
  out.N8N_INSTANCE_OWNER_FIRST_NAME = checkName(env.N8N_INSTANCE_OWNER_FIRST_NAME, 'Instance', 'N8N_INSTANCE_OWNER_FIRST_NAME');
  out.N8N_INSTANCE_OWNER_LAST_NAME = checkName(env.N8N_INSTANCE_OWNER_LAST_NAME, 'Owner', 'N8N_INSTANCE_OWNER_LAST_NAME');
  out.N8N_INSTANCE_OWNER_PASSWORD_HASH = ownerPasswordHash(env);
  log(`owner account from variables: ${out.N8N_INSTANCE_OWNER_EMAIL}`);
  return out;
}

function printEnv(env) {
  const out = buildEnv(env);
  const lines = Object.entries(out).map(([key, value]) => `export ${key}=${shellQuote(value)}`);
  process.stdout.write(`${lines.join('\n')}\n`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pingPostgres(pg, env) {
  const client = new pg.Client({
    host: env.DB_POSTGRESDB_HOST,
    port: Number(env.DB_POSTGRESDB_PORT) || 5432,
    database: env.DB_POSTGRESDB_DATABASE,
    user: env.DB_POSTGRESDB_USER,
    password: env.DB_POSTGRESDB_PASSWORD,
    connectionTimeoutMillis: 5000,
  });
  client.on('error', () => {});
  try {
    await client.connect();
    await client.query('SELECT 1');
  } finally {
    await client.end().catch(() => {});
  }
}

async function waitForDb(env) {
  if (String(env.DB_TYPE ?? '').trim() !== 'postgresdb' || !env.DB_POSTGRESDB_HOST) {
    log('DB_TYPE is not postgresdb; not waiting for a database');
    return;
  }
  const pg = load('pg');
  const deadline = Date.now() + DB_WAIT_SECONDS * 1000;
  let lastError = '';
  let lastLog = 0;
  while (Date.now() < deadline) {
    try {
      await pingPostgres(pg, env);
      log(`Postgres at ${env.DB_POSTGRESDB_HOST} is ready`);
      return;
    } catch (error) {
      lastError = error.message;
    }
    if (Date.now() - lastLog > 30000) {
      log(`waiting for Postgres at ${env.DB_POSTGRESDB_HOST} (${lastError})`);
      lastLog = Date.now();
    }
    await sleep(DB_RETRY_MS);
  }
  warn(`Postgres did not answer within ${DB_WAIT_SECONDS} s (${lastError}); starting n8n anyway`);
}

async function selfTest() {
  const bcrypt = load('bcryptjs');
  hashPassword(bcrypt, 'Railway-self-test-1');
  if (typeof load('pg').Client !== 'function') throw new Error('pg.Client not found next to n8n');
  const sample = buildEnv({ PORT: 'x', GENERIC_TIMEZONE: 'Mars/Base', N8N_ENCRYPTION_KEY: 'k',
    N8N_INSTANCE_OWNER_EMAIL: 'not an email', N8N_OWNER_PASSWORD: 'short' });
  if (sample.N8N_INSTANCE_OWNER_EMAIL !== DEFAULT_EMAIL || sample.N8N_PORT !== DEFAULT_PORT
    || !HASH_PATTERN.test(sample.N8N_INSTANCE_OWNER_PASSWORD_HASH)) {
    throw new Error('fallbacks do not work');
  }
  if (shellQuote("a'b") !== `'a'\\''b'`) throw new Error('shell quoting is broken');
  process.stdout.write('railway-n8n boot helper works (bcryptjs, pg, fallbacks)\n');
}

async function main(args, env) {
  if (args.includes('--self-test')) return selfTest();
  if (args[0] === 'wait-db') return waitForDb(env);
  if (args[0] === 'env') return printEnv(env);
  throw new Error('usage: railway-n8n-boot.cjs wait-db | env | --self-test');
}

main(process.argv.slice(2), process.env).catch((error) => {
  log(`ERROR: ${error.message}`);
  process.exit(1);
});
