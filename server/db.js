// Camada de dados da Barbearia Studio Maldini.
// Usa @libsql/client: em produção conecta num banco Turso (SQLite na nuvem,
// persistente) via TURSO_DATABASE_URL/TURSO_AUTH_TOKEN; localmente, sem essas
// variáveis, cai automaticamente para um arquivo SQLite local (mesma API).

const path = require("node:path");
const crypto = require("node:crypto");
const { createClient } = require("@libsql/client");

const DB_PATH = path.join(__dirname, "..", "maldini.db");
const url = process.env.TURSO_DATABASE_URL || `file:${DB_PATH}`;
const authToken = process.env.TURSO_AUTH_TOKEN;

const db = createClient({ url, authToken });

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    telefone TEXT,
    senha_hash TEXT NOT NULL,
    criado_em TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS barbers (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    cargo TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS services (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    categoria TEXT,
    preco_centavos INTEGER NOT NULL,
    duracao_min INTEGER NOT NULL,
    descricao TEXT,
    destaque INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS business_hours (
    weekday INTEGER PRIMARY KEY,
    abre TEXT,
    fecha TEXT,
    fechado INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    service_id TEXT NOT NULL REFERENCES services(id),
    barber_id TEXT REFERENCES barbers(id),
    data TEXT NOT NULL,
    hora TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmado',
    criado_em TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_appointments_data ON appointments(data)`,
  `CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments(user_id)`,
  `CREATE TABLE IF NOT EXISTS whatsapp_auth (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  )`
];

// -------- Seed (só roda se as tabelas estiverem vazias) --------

const BARBERS_SEED = [
  { id: "lincoln-maldini", nome: "Lincoln Maldini", cargo: "Barbeiro • Fundador" },
  { id: "kaylon", nome: "Kaylon", cargo: "Barbeiro" }
];

const SERVICES_SEED = [
  { id: "cabelo", nome: "Cabelo", categoria: "Cabelo", preco_centavos: 4990, duracao_min: 55, descricao: "Corte de cabelo completo, com acabamento de excelência.", destaque: 0 },
  { id: "cabelo-barba", nome: "Cabelo + Barba", categoria: "Combo", preco_centavos: 7990, duracao_min: 55, descricao: "Combo completo de corte de cabelo e barba.", destaque: 0 },
  { id: "cabelo-sobrancelha", nome: "Cabelo + Sobrancelha", categoria: "Combo", preco_centavos: 5990, duracao_min: 55, descricao: "Corte de cabelo com design de sobrancelha.", destaque: 0 },
  { id: "cabelo-barba-sobrancelha", nome: "Cabelo + Barba + Sobrancelha", categoria: "Combo", preco_centavos: 8990, duracao_min: 55, descricao: "O combo completo: cabelo, barba e sobrancelha em um só atendimento.", destaque: 1 },
  { id: "barba", nome: "Barba", categoria: "Barba", preco_centavos: 3990, duracao_min: 30, descricao: "Modelagem e acabamento de barba com navalha.", destaque: 0 },
  { id: "barba-sobrancelha", nome: "Barba + Sobrancelha", categoria: "Combo", preco_centavos: 4490, duracao_min: 40, descricao: "Modelagem de barba com design de sobrancelha.", destaque: 0 },
  { id: "pezinho", nome: "Pezinho", categoria: "Cabelo", preco_centavos: 1490, duracao_min: 20, descricao: "Acabamento de pezinho e contorno.", destaque: 0 },
  { id: "sobrancelha", nome: "Sobrancelha", categoria: "Sobrancelha", preco_centavos: 1000, duracao_min: 10, descricao: "Design e acabamento de sobrancelha.", destaque: 0 }
];

// weekday: 0=domingo ... 6=sábado (igual Date#getDay())
const BUSINESS_HOURS_SEED = [
  { weekday: 0, abre: null, fecha: null, fechado: 1 }, // domingo
  { weekday: 1, abre: "10:00", fecha: "21:00", fechado: 0 }, // segunda
  { weekday: 2, abre: "10:00", fecha: "21:00", fechado: 0 }, // terça
  { weekday: 3, abre: "10:00", fecha: "21:00", fechado: 0 }, // quarta
  { weekday: 4, abre: "10:00", fecha: "22:00", fechado: 0 }, // quinta
  { weekday: 5, abre: "10:00", fecha: "22:00", fechado: 0 }, // sexta
  { weekday: 6, abre: "10:00", fecha: "20:00", fechado: 0 } // sábado
];

async function contar(tabela) {
  const resultado = await db.execute(`SELECT COUNT(*) AS total FROM ${tabela}`);
  return Number(resultado.rows[0].total);
}

async function seedIfEmpty() {
  if ((await contar("barbers")) === 0) {
    for (const b of BARBERS_SEED) {
      await db.execute({
        sql: "INSERT INTO barbers (id, nome, cargo) VALUES (?, ?, ?)",
        args: [b.id, b.nome, b.cargo]
      });
    }
  }

  if ((await contar("services")) === 0) {
    for (const s of SERVICES_SEED) {
      await db.execute({
        sql: `INSERT INTO services (id, nome, categoria, preco_centavos, duracao_min, descricao, destaque)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [s.id, s.nome, s.categoria, s.preco_centavos, s.duracao_min, s.descricao, s.destaque]
      });
    }
  }

  if ((await contar("business_hours")) === 0) {
    for (const h of BUSINESS_HOURS_SEED) {
      await db.execute({
        sql: "INSERT INTO business_hours (weekday, abre, fecha, fechado) VALUES (?, ?, ?, ?)",
        args: [h.weekday, h.abre, h.fecha, h.fechado]
      });
    }
  }
}

// Adiciona colunas novas em bancos já existentes (SQLite não suporta
// "ADD COLUMN IF NOT EXISTS", então checamos o schema atual antes).
async function garantirColuna(tabela, coluna, definicao) {
  const info = await db.execute(`PRAGMA table_info(${tabela})`);
  const existe = info.rows.some((c) => c.name === coluna);
  if (!existe) {
    await db.execute(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${definicao}`);
  }
}

let inicializado = false;

async function initDb() {
  if (inicializado) return;
  for (const statement of SCHEMA_STATEMENTS) {
    await db.execute(statement);
  }
  // Login com Google (adicionado depois do lançamento inicial).
  await garantirColuna("users", "google_id", "TEXT");
  await db.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id)");

  // Permissões de administrador (barbeiros), promovidos automaticamente
  // via ADMIN_EMAILS — ver server/admin.js.
  await garantirColuna("users", "role", "TEXT NOT NULL DEFAULT 'cliente'");
  await garantirColuna("users", "barber_id", "TEXT REFERENCES barbers(id)");

  await seedIfEmpty();
  inicializado = true;
}

function uuid() {
  return crypto.randomUUID();
}

// Helpers no estilo "prepare/get/all/run" para deixar as rotas enxutas.
async function get(sql, args = []) {
  const resultado = await db.execute({ sql, args });
  return resultado.rows[0];
}

async function all(sql, args = []) {
  const resultado = await db.execute({ sql, args });
  return resultado.rows;
}

async function run(sql, args = []) {
  return db.execute({ sql, args });
}

module.exports = { db, uuid, initDb, get, all, run };
