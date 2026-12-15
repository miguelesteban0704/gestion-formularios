import crypto from "node:crypto";
import { writeFileSync } from "node:fs";
import { connectDB, pool, query } from "../config/db.js";
import * as userRepo from "../repositories/user.repo.js";
import * as sessionRepo from "../repositories/session.repo.js";
import { generateJti, getTokenExpiryDate, signToken } from "../utils/token.js";

await connectDB();
const code = `qa-panel-${crypto.randomUUID().slice(0, 8)}`;
const { rows: entRows } = await query(
  `INSERT INTO entities (code, name, category) VALUES ($1, $2, 'qa') RETURNING id`,
  [code, `QA panel probe ${code}`],
);
const entityId = entRows[0].id;
const user = await userRepo.createLocalUser({
  name: "QA Panel Probe",
  email: `qa-panel-${crypto.randomUUID()}@example.invalid`,
  passwordHash: null,
  role: "form_creator",
  entityId,
});
const jti = generateJti();
await sessionRepo.createSession({
  userId: user._id,
  jti,
  deviceInfo: { probe: true },
  ip: "127.0.0.1",
  userAgent: "panel-load-probe",
  expiresAt: getTokenExpiryDate(),
});
const token = signToken({ id: user._id, jti });
const fixture = { entityId, entityCode: code, userId: user._id, token };
writeFileSync("C:/Users/migue/AppData/Local/Temp/opencode/panel-probe-fixture.json", JSON.stringify(fixture));
console.log(JSON.stringify({ ok: true, entityCode: code, userId: user._id }));
await pool.end();
