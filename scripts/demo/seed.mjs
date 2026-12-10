#!/usr/bin/env node
// Siembra usuarios demo (idempotente). Uso:
//   SUPABASE_SERVICE_ROLE_KEY=... NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=... node scripts/demo/seed.mjs
// Inserta contenido iniciando sesión como cada usuario demo (RLS y triggers reales).
import { createClient } from "@supabase/supabase-js";
import { adminClient, listAllUsers, isDemo, DEMO_PASSWORD, KEEP_USERNAME, UDP } from "./_lib.mjs";

const { url, admin } = adminClient();
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY;
if (!anonKey) {
  console.error("Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (está en .env.local / .env.example).");
  process.exit(1);
}

const DEMO = [
  { username: "jhondoe", name: "Jhon Doe", status: "online", msg: "🚀 Construyendo en el Supabase Builder Day", off: [0, 0] },
  { username: "janedoe", name: "Jane Doe", status: "busy", msg: "Realtime > polling 😎", off: [0.01, 0] },
  { username: "camirojas", name: "Camila Rojas", status: "online", msg: "¿Chelas después? 🍻", off: [-0.01, 0.01] },
  { username: "matifuentes", name: "Matías Fuentes", status: "away", msg: "Deployando en Vercel…", off: [0, -0.01] },
  { username: "valesoto", name: "Valentina Soto", status: "online", msg: "Edge Functions everywhere ⚡", off: [0.01, 0.01] },
  { username: "benjamunoz", name: "Benjamín Muñoz", status: "offline", msg: "Santiago 🇨🇱", off: [-0.01, -0.01] },
];

const ok = (label, { data, error }) => {
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
};

// ---------- usuarios ----------
const existing = await listAllUsers(admin);
const byEmail = new Map(existing.map((u) => [u.email, u]));
const ids = {};
for (const d of DEMO) {
  const email = `${d.username}@demo.oldichat.app`;
  let u = byEmail.get(email);
  if (!u) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { username: d.username, display_name: d.name, demo: true },
    });
    if (error) throw error;
    u = data.user;
    console.log(`+ usuario ${d.username}`);
  } else if (!isDemo(u)) {
    await admin.auth.admin.updateUserById(u.id, { user_metadata: { ...u.user_metadata, demo: true } });
  }
  ids[d.username] = u.id;
}
const { data: keep } = await admin.from("profiles").select("id").eq("username", KEEP_USERNAME).maybeSingle();
if (keep) ids[KEEP_USERNAME] = keep.id;
else console.warn(`! No existe ${KEEP_USERNAME}; el grupo y contactos saldrán sin esa cuenta.`);

// ---------- sesiones ----------
const sb = {};
for (const d of DEMO) {
  const c = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  ok(`login ${d.username}`, await c.auth.signInWithPassword({ email: `${d.username}@demo.oldichat.app`, password: DEMO_PASSWORD }));
  sb[d.username] = c;
  ok(`perfil ${d.username}`, await c.from("profiles").update({ status: d.status, personal_message: d.msg, display_name: d.name }).eq("id", ids[d.username]));
}

// ---------- contactos (ambas direcciones; los de dprdrm vía service role) ----------
const everyone = Object.keys(ids);
const contactRows = [];
for (const a of everyone) for (const b of everyone) if (a !== b) contactRows.push({ user_id: ids[a], contact_id: ids[b] });
ok("contactos", await admin.from("contacts").upsert(contactRows, { onConflict: "user_id,contact_id", ignoreDuplicates: true }));
console.log(`contactos: ${contactRows.length} filas`);

// ---------- ubicaciones (Personas cerca), solo si la tabla ya existe ----------
{
  const probe = await admin.from("user_locations").select("user_id", { head: true, count: "exact" });
  if (probe.error) {
    console.warn(`user_locations no disponible aún (${probe.error.code ?? probe.error.message}); re-ejecuta el seed cuando exista.`);
  } else {
    for (const d of DEMO) {
      const lat = +(UDP.lat + d.off[0]).toFixed(2);
      const lon = +(UDP.lon + d.off[1]).toFixed(2);
      const { error } = await sb[d.username]
        .from("user_locations")
        .upsert({ user_id: ids[d.username], lat, lon, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
      if (error) console.warn(`ubicación ${d.username}: ${error.message}`);
    }
    console.log("ubicaciones demo actualizadas");
  }
}

// ---------- helpers de contenido ----------
const say = (u, conv, body, kind = "text") =>
  sb[u].from("messages").insert({ conversation_id: conv, sender_id: ids[u], body, kind }).then((r) => ok(`msg ${u}`, r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const countMsgs = async (conv) =>
  (await admin.from("messages").select("*", { count: "exact", head: true }).eq("conversation_id", conv)).count ?? 0;

// ---------- lugares cerca de la UDP ----------
const fn = await sb.jhondoe.functions.invoke("places-nearby", { body: { lat: UDP.lat, lon: UDP.lon, radius: 1000 } });
if (fn.error) console.warn("places-nearby falló:", fn.error.message);
const { data: nearby } = await admin
  .from("places").select("id, name, category, lat, lon")
  .gte("lat", UDP.lat - 0.0095).lte("lat", UDP.lat + 0.0095)
  .gte("lon", UDP.lon - 0.0115).lte("lon", UDP.lon + 0.0115);
const dist = (p) => Math.hypot((p.lat - UDP.lat) * 111320, (p.lon - UDP.lon) * 92600);
const sorted = (nearby ?? []).filter((p) => dist(p) <= 1000).sort((a, b) => dist(a) - dist(b));
const bars = sorted.filter((p) => ["bar", "pub", "biergarten"].includes(p.category));
const pool = bars.length >= 3 ? bars : [...bars, ...sorted.filter((p) => !bars.includes(p) && ["restaurant", "cafe", "fast_food"].includes(p.category))];
console.log(`lugares cerca UDP: ${sorted.length} · candidatos: ${pool.length}`, pool.slice(0, 4).map((p) => p.name));
const barOptions = pool.slice(0, 4).map((p) => `🍻 ${p.name}`.slice(0, 120));

// ---------- muro ----------
const POSTS = {
  jhondoe: [
    "🚀 Arrancó el #SupabaseBuilderDay en Santiago: 90 minutos para construir. Yo voy con chat en tiempo real sobre #Realtime y RLS bien apretadito. #Santiago",
    "Auth + Postgres + #Realtime y ya tengo mensajes en vivo. Ahora a deployar en #Vercel. ¡Quedan 40 minutos! ⏱️",
  ],
  janedoe: [
    "Realtime > polling 😎 Suscribirse a cambios de Postgres con 5 líneas es adictivo. #SupabaseBuilderDay #Realtime",
    "Políticas RLS escritas a las apuradas = bugs sutiles 🐛 Consejo: probar cada policy con 2 usuarios distintos. #SupabaseBuilderDay",
  ],
  camirojas: [
    "¿Quién se suma a unas chelitas cerca de la #UDP después del Builder Day? 🍻 Barrio universitario, Santiago centro. #Chelas #Santiago",
    "Storage + avatares listos 📸 Falta pulir el diseño y ya estamos. #SupabaseBuilderDay",
    "Dato: el hackathon dura solo 90 minutos y aun así sale cada proyecto 🔥 #SupabaseBuilderDay #Santiago",
  ],
  matifuentes: [
    "Deployando en #Vercel con cada push a main 🚢 Cero CI, puro vibe. #SupabaseBuilderDay",
    "Si el build pasa, hay chelas 🍺 Si no, también, pero con más pena. #Chelas #UDP",
  ],
  valesoto: [
    "Edge Functions everywhere ⚡ Mi función trae lugares cercanos y los cachea en Postgres. #SupabaseBuilderDay #Santiago",
    "Prueba tu app en el celular antes de la demo 📱 ¡Cambia todo! #Vercel #SupabaseBuilderDay",
  ],
  benjamunoz: [
    "Santiago 🇨🇱 lleno de devs hoy. Gracias al equipo del Builder Day, aprendí harto de #Realtime. #SupabaseBuilderDay",
    "Busco lugar bueno para chelitas cerca de la #UDP, ¡recomienden! 🍻 #Chelas #Santiago",
  ],
};

const { count: postCount } = await admin.from("posts").select("*", { count: "exact", head: true }).in("author_id", Object.values(ids));
if (postCount) {
  console.log(`muro: ya hay ${postCount} posts, se omite`);
} else {
  const made = {};
  for (const [u, list] of Object.entries(POSTS)) {
    made[u] = [];
    for (const body of list) {
      if (body.length > 250) throw new Error(`post demasiado largo (${body.length}): ${body}`);
      const row = ok(`post ${u}`, await sb[u].from("posts").insert({ author_id: ids[u], body }).select("id").single());
      made[u].push(row.id);
      await sleep(150);
    }
  }
  if (barOptions.length >= 2) {
    const pid = ok("poll", await sb.camirojas.rpc("create_post_poll", { p: made.camirojas[0], question: "¿Dónde vamos por unas chelas cerca de la UDP?", options: barOptions, multiple: false }));
    const { data: opts } = await admin.from("poll_options").select("id, position").eq("poll_id", pid).order("position");
    for (const [i, u] of ["jhondoe", "janedoe", "camirojas", "matifuentes", "valesoto"].entries()) {
      ok(`voto ${u}`, await sb[u].rpc("vote_post_poll", { poll: pid, option_ids: [opts[i % opts.length].id] }));
    }
  } else console.warn("! sin bares cerca: se omite la encuesta del muro");
  const rid = ok("raffle", await sb.valesoto.rpc("create_post_raffle", { p: made.valesoto[1], title: "Sorteo de stickers de Supabase 🎁", prize: "Pack de stickers de Supabase" }));
  for (const u of ["jhondoe", "janedoe", "camirojas", "matifuentes", "benjamunoz"]) ok(`join raffle ${u}`, await sb[u].rpc("join_post_raffle", { r: rid }));
  ok("repost", await sb.matifuentes.from("posts").insert({ author_id: ids.matifuentes, body: "Esto 👇 Me sumo, chelas post Builder Day sí o sí 🍻 #Chelas #UDP", repost_of: made.camirojas[0] }));
  const likes = [];
  const allPosts = Object.entries(made).flatMap(([u, l]) => l.map((id) => ({ u, id })));
  for (const [i, p] of allPosts.entries()) {
    for (const [j, v] of DEMO.entries()) if (v.username !== p.u && (i + j) % 3 !== 0) likes.push({ post_id: p.id, user_id: ids[v.username] });
  }
  ok("likes", await admin.from("post_likes").upsert(likes, { onConflict: "post_id,user_id", ignoreDuplicates: true }));
  console.log(`muro: ${allPosts.length + 1} posts, ${likes.length} likes`);
}

// ---------- chats 1:1 ----------
async function direct(a, b, lines) {
  const conv = ok("direct", await sb[a].rpc("get_or_create_direct", { other: ids[b] }));
  if ((await countMsgs(conv)) > 0) return console.log(`chat ${a}-${b}: ya tiene mensajes`);
  for (const [who, body, kind] of lines) {
    await say(who, conv, body, kind ?? "text");
    await sleep(120);
  }
  console.log(`chat ${a}-${b}: ${lines.length} mensajes`);
}
await direct("jhondoe", "janedoe", [
  ["jhondoe", "Jane, ¿cómo vas con el chat? Yo recién conecté Realtime 🚀"],
  ["janedoe", "Bien po, ya mandamos mensajes en vivo. El RLS me tuvo una hora jaja"],
  ["jhondoe", "Típico. ¿Me pasas la policy de conversation_members?"],
  ["janedoe", "Dale, te la paso en un rato. ¡Estate atento!"],
  ["jhondoe", "¡Atento!", "nudge"],
  ["janedoe", "Jajaja zumbido, ya ya, voy 😂"],
  ["jhondoe", "🔥", "sticker"],
  ["janedoe", "Después de la demo nos vamos por unas chelas, ¿cachai?"],
]);
await direct("camirojas", "valesoto", [
  ["camirojas", "Vale, ¿viste que armaron la encuesta pa las chelas? 🍻"],
  ["valesoto", "Sí po, ya voté. Yo voto por el que esté más cerca de la UDP"],
  ["camirojas", "Obvio, que no sea lejos, que después hay que volver al metro"],
  ["valesoto", "Jaja cierto. ¿Terminaste lo de Storage?"],
  ["camirojas", "Casi, falta que suban bien las fotos. Dame 10 minutos"],
  ["valesoto", "Todo bien, nos vemos allá 🙌"],
]);

// ---------- grupo Builder Day 🚀 ----------
const { data: mine } = await admin.from("conversation_members").select("conversation_id").eq("user_id", ids.jhondoe);
const { data: groupsExisting } = await admin.from("conversations").select("id").eq("type", "group").eq("name", "Builder Day 🚀").in("id", (mine ?? []).map((m) => m.conversation_id));
let group = groupsExisting?.[0]?.id;
if (!group) {
  group = ok("grupo", await sb.jhondoe.rpc("create_group", { group_name: "Builder Day 🚀", member_ids: Object.values(ids).filter((i) => i !== ids.jhondoe), place: null }));
  console.log("+ grupo Builder Day 🚀");
}
if ((await countMsgs(group)) === 0) {
  const lines = [
    ["jhondoe", "¡Buenas tardes equipo! Bienvenidos al grupo del Builder Day 🚀"],
    ["janedoe", "Holaaa. Ya tengo el login y los chats funcionando con Realtime 😎"],
    ["matifuentes", "Yo estoy deployando en Vercel, cada push sale a producción"],
    ["valesoto", "Mi Edge Function ya trae los lugares cerca de la UDP ⚡"],
    ["camirojas", "Entonces confirmamos chelitas después de la demo 🍻"],
    ["benjamunoz", "Obvio que sí, yo invito la primera ronda jaja"],
    ["jhondoe", "Armemos una encuesta para elegir dónde vamos"],
  ];
  for (const [u, b] of lines) {
    await say(u, group, b);
    await sleep(120);
  }
  if (barOptions.length >= 2) {
    const pid = ok("poll grupo", await sb.jhondoe.rpc("create_poll", { conv: group, question: "¿Dónde vamos por unas chelas?", options: barOptions, multiple: false, closes: null }));
    const { data: opts } = await admin.from("poll_options").select("id").eq("poll_id", pid).order("position");
    for (const [i, u] of ["jhondoe", "janedoe", "camirojas", "matifuentes", "valesoto", "benjamunoz"].entries()) {
      ok(`voto grupo ${u}`, await sb[u].rpc("vote_poll", { poll: pid, option_ids: [opts[(i < 4 ? 0 : i) % opts.length].id] }));
    }
  }
  const rid = ok("raffle grupo", await sb.camirojas.rpc("create_raffle", { conv: group, title: "Sorteo de stickers de Supabase 🎁", prize: "Stickers de Supabase" }));
  for (const u of ["jhondoe", "janedoe", "matifuentes", "valesoto", "benjamunoz"]) ok(`join grupo ${u}`, await sb[u].rpc("join_raffle", { r: rid }));
  const tail = [
    ["matifuentes", "¡Ganó el bar de siempre! Nos vemos a las 21:45 🍺"],
    ["valesoto", "Anotado, llevo los stickers 😄"],
    ["janedoe", "Último esfuerzo y a celebrar, #SupabaseBuilderDay 🎉"],
    ["jhondoe", "Crucemos los dedos para que no se caiga producción 🤞"],
  ];
  for (const [u, b] of tail) {
    await say(u, group, b);
    await sleep(120);
  }
  console.log("grupo: mensajes, encuesta y sorteo creados");
}

// ---------- evento ----------
const { data: evExisting } = await admin.from("events").select("id").eq("title", "Chelas post Builder Day 🍻").limit(1);
if (!evExisting?.length) {
  const place = pool[0];
  if (!place) console.warn("! sin lugar cercano: se omite el evento");
  else {
    // Hoy a las 21:45 hora de Chile (verano, UTC-3).
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date());
    const startsAt = new Date(`${today}T21:45:00-03:00`).toISOString();
    ok("evento", await sb.jhondoe.from("events").insert({
      place_id: place.id, conversation_id: group, title: "Chelas post Builder Day 🍻",
      description: "Después de la demo, chelitas cerca de la UDP.", starts_at: startsAt, created_by: ids.jhondoe,
    }));
    await say("jhondoe", group, `📅 Nuevo evento: Chelas post Builder Day 🍻 en ${place.name}, hoy a las 21:45.`, "system");
    console.log(`+ evento en ${place.name} (${startsAt})`);
  }
}

console.log("\nSeed listo. Usuarios demo:", DEMO.map((d) => d.username).join(", "));
