#!/usr/bin/env node
// Limpia usuarios de prueba. Por defecto --dry-run; usa --yes para ejecutar.
// Conserva: usernames "dprdrm" y "Tiare" y los usuarios demo (user_metadata.demo === true).
// Uso: SUPABASE_SERVICE_ROLE_KEY=... node scripts/demo/cleanup.mjs [--yes]
import { adminClient, listAllUsers, isDemo, KEEP_USERNAMES } from "./_lib.mjs";

const execute = process.argv.includes("--yes");
const { admin } = adminClient();

const users = await listAllUsers(admin);
const { data: profiles, error: pe } = await admin.from("profiles").select("id, username");
if (pe) throw pe;
const uname = new Map(profiles.map((p) => [p.id, p.username]));

const victims = users.filter((u) => !isDemo(u) && !KEEP_USERNAMES.includes(uname.get(u.id)));
const keepers = users.filter((u) => !victims.includes(u));
const ids = victims.map((u) => u.id);

console.log(`Modo: ${execute ? "EJECUTAR" : "dry-run"}`);
console.log(`Usuarios totales: ${users.length} · se conservan: ${keepers.length} (${keepers.map((u) => uname.get(u.id) ?? u.email).join(", ")})`);
console.log(`Usuarios a borrar: ${victims.length}`);
console.log(victims.map((u) => `  - ${uname.get(u.id) ?? "(sin perfil)"} <${u.email ?? "sin correo"}>`).join("\n"));
if (!ids.length) {
  console.log("Nada que borrar.");
  process.exit(0);
}

const count = async (table, col) => {
  const { count, error } = await admin.from(table).select("*", { count: "exact", head: true }).in(col, ids);
  if (error) throw error;
  return count ?? 0;
};
const counts = {
  events: await count("events", "created_by"),
  posts: await count("posts", "author_id"),
  polls: await count("polls", "created_by"),
  raffles: await count("raffles", "created_by"),
  messages: await count("messages", "sender_id"),
  conversations_creadas: await count("conversations", "created_by"),
  contacts: await count("contacts", "user_id"),
};
console.log("Conteos asociados a esos usuarios:", counts);

// Conversaciones que quedarían sin miembros tras borrar a las víctimas.
const { data: members, error: me } = await admin.from("conversation_members").select("conversation_id, user_id");
if (me) throw me;
const byConv = new Map();
for (const m of members) {
  if (!byConv.has(m.conversation_id)) byConv.set(m.conversation_id, []);
  byConv.get(m.conversation_id).push(m.user_id);
}
const { data: allConvs, error: ce } = await admin.from("conversations").select("id");
if (ce) throw ce;
const idSet = new Set(ids);
const orphanConvs = allConvs
  .map((c) => c.id)
  .filter((cid) => (byConv.get(cid) ?? []).every((u) => idSet.has(u)));
console.log(`Conversaciones que quedarían sin miembros: ${orphanConvs.length}`);

async function listFolder(bucket, prefix) {
  const files = [];
  const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) return files;
  for (const it of data ?? []) {
    const p = prefix ? `${prefix}/${it.name}` : it.name;
    if (it.id) files.push(p);
    else files.push(...(await listFolder(bucket, p)));
  }
  return files;
}
const avatarFiles = (await Promise.all(ids.map((id) => listFolder("avatars", id)))).flat();
const mediaFiles = (await Promise.all(orphanConvs.map((cid) => listFolder("chat-media", cid)))).flat();
console.log(`Storage: avatars=${avatarFiles.length} · chat-media=${mediaFiles.length}`);

if (!execute) {
  console.log("\nDry-run: no se borró nada. Ejecuta con --yes cuando el orquestador lo indique.");
  process.exit(0);
}

const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const must = (label, { error }) => {
  if (error) throw new Error(`${label}: ${error.message}`);
};

for (const part of chunk(avatarFiles, 100)) must("storage avatars", await admin.storage.from("avatars").remove(part));
for (const part of chunk(mediaFiles, 100)) must("storage chat-media", await admin.storage.from("chat-media").remove(part));

must("events", await admin.from("events").delete().in("created_by", ids));
must("posts", await admin.from("posts").delete().in("author_id", ids)); // cascada: hashtags, likes, polls/raffles del post
must("polls", await admin.from("polls").delete().in("created_by", ids));
must("raffles", await admin.from("raffles").delete().in("created_by", ids));

for (const u of victims) must(`deleteUser ${u.id}`, await admin.auth.admin.deleteUser(u.id));

// Tras borrar usuarios, borra conversaciones sin miembros (cascada: mensajes, encuestas, sorteos).
for (const part of chunk(orphanConvs, 100)) must("conversations", await admin.from("conversations").delete().in("id", part));

console.log(`Listo: ${victims.length} usuarios borrados, ${orphanConvs.length} conversaciones vacías borradas.`);
