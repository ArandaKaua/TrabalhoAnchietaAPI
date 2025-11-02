
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const express = require("express");
const cors = require("cors");
const app = express();

const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(process.cwd(), "escolas.db.json");

app.use(cors());
app.use(express.json({ limit: "1mb" }));

async function loadDB() {
  try {
    await fsp.access(DB_FILE, fs.constants.F_OK);
  } catch {
    await fsp.writeFile(DB_FILE, JSON.stringify([], null, 2), "utf-8");
  }
  const raw = await fsp.readFile(DB_FILE, "utf-8");
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) throw new Error("DB corrompido");
    return data;
  } catch {
    await fsp.writeFile(DB_FILE, JSON.stringify([], null, 2), "utf-8");
    return [];
  }
}

async function saveDB(escolas) {
  await fsp.writeFile(DB_FILE, JSON.stringify(escolas, null, 2), "utf-8");
}

function genId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `esc_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
}

function validateEscola(payload, { partial = false } = {}) {
  const errors = [];
  const out = {};

  const fields = {
    nome: "string",
    endereco: "string",
    telefone: "string",
    diretor: "string"
  };

  if (!partial) {
    if (typeof payload?.nome !== "string" || payload.nome.trim().length < 2) {
      errors.push("nome é obrigatório (min 2 chars)");
    }
  }
  for (const [key, typ] of Object.entries(fields)) {
    if (payload[key] !== undefined) {
      if (typeof payload[key] !== typ) errors.push(`${key} deve ser ${typ}`);
      else if (typ === "string") out[key] = payload[key].trim();
    }
  }
  return { ok: errors.length === 0, errors, value: out };
}

app.get("/", (_req, res) => {
  res.json({
    name: "escolas-api",
    version: "1.0.0",
    endpoints: {
      list: "GET /escolas?q=nome&limit=&offset=",
      get: "GET /escolas/:id",
      create: "POST /escolas",
      update: "PUT /escolas/:id",
      delete: "DELETE /escolas/:id"
    }
  });
});

app.get("/escolas", async (req, res) => {
  const q = (req.query.q || "").toString().toLowerCase();
  const limit = Math.min(parseInt(req.query.limit || "50", 10), 200);
  const offset = Math.max(parseInt(req.query.offset || "0", 10), 0);

  const escolas = await loadDB();
  let data = escolas;
  if (q) {
    data = data.filter(
      (e) =>
        e.nome.toLowerCase().includes(q) ||
        (e.endereco || "").toLowerCase().includes(q) ||
        (e.diretor || "").toLowerCase().includes(q)
    );
  }
  const total = data.length;
  const page = data.slice(offset, offset + limit);

  res.json({ total, limit, offset, data: page });
});

app.get("/escolas/:id", async (req, res) => {
  const escolas = await loadDB();
  const escola = escolas.find((e) => e.id === req.params.id);
  if (!escola) return res.status(404).json({ error: "escola não encontrada" });
  res.json(escola);
});

app.post("/escolas", async (req, res) => {
  const { ok, errors, value } = validateEscola(req.body);
  if (!ok) return res.status(400).json({ errors });

  const escolas = await loadDB();
  const now = new Date().toISOString();
  const nova = {
    id: genId(),
    nome: value.nome,
    endereco: value.endereco || null,
    telefone: value.telefone || null,
    diretor: value.diretor || null,
    createdAt: now,
    updatedAt: now
  };
  escolas.push(nova);
  await saveDB(escolas);
  res.status(201).json(nova);
});

app.put("/escolas/:id", async (req, res) => {
  const { ok, errors, value } = validateEscola(req.body, { partial: true });
  if (!ok) return res.status(400).json({ errors });

  const escolas = await loadDB();
  const idx = escolas.findIndex((e) => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "escola não encontrada" });

  const before = escolas[idx];
  const after = {
    ...before,
    ...value,
    updatedAt: new Date().toISOString()
  };
  escolas[idx] = after;
  await saveDB(escolas);
  res.json(after);
});

app.delete("/escolas/:id", async (req, res) => {
  const escolas = await loadDB();
  const idx = escolas.findIndex((e) => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "escola não encontrada" });
  const [removed] = escolas.splice(idx, 1);
  await saveDB(escolas);
  res.json({ removed });
});

app.listen(PORT, () => {
  console.log(`Escolas API rodando em http://localhost:${PORT}`);
  console.log(`DB: ${DB_FILE}`);
});
