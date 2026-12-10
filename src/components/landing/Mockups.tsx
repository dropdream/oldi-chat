import type { CSSProperties } from "react";
import styles from "./landing.module.css";

const contacts = [
  { n: "Sofi", m: "♪ escuchando música…", c: "#0B5FFF", st: "#22c55e", u: 2 },
  { n: "Equipo Café", m: "Nos vemos a las 18:00", c: "#38BDF8", st: "#22c55e", u: 5 },
  { n: "Mati", m: "Ocupado, estudiando", c: "#0A3D91", st: "#ef4444", u: 0 },
  { n: "Cami", m: "Vuelvo en un rato", c: "#2D8CFF", st: "#f59e0b", u: 0 },
];

function Avatar({ name, color, st }: { name: string; color: string; st: string }) {
  return (
    <span className={styles.avatar} style={{ background: color, "--st": st } as CSSProperties}>
      {name[0]}
    </span>
  );
}

function Messages() {
  return (
    <div className={styles.msgs}>
      <div className={styles.bubble}>¡Holaaa! ¿Vamos al parque hoy? 🌳</div>
      <div className={`${styles.bubble} ${styles.bubbleMe}`}>¡Dale! A las 6 nos vemos</div>
      <div className={styles.nudge}>⚡ Sofi te envió un zumbido</div>
      <div className={styles.bubble}>Ya voy saliendo 📍</div>
    </div>
  );
}

export function PhoneMock({ view = "chat", small = false }: { view?: "chat" | "list"; small?: boolean }) {
  return (
    <div className={`${styles.phone} ${small ? styles.phoneSm : ""}`} aria-hidden="true">
      <div className={styles.screen}>
        <span className={styles.notch} />
        {view === "list" ? (
          <>
            <div className={styles.appBar}>
              <h4>Contactos</h4>
              <small>● Disponible · Hola mundo</small>
            </div>
            {contacts.map((c) => (
              <div key={c.n} className={styles.contact}>
                <Avatar name={c.n} color={c.c} st={c.st} />
                <div className={styles.who}>
                  <b>{c.n}</b>
                  <span>{c.m}</span>
                </div>
                {c.u > 0 && <em className={styles.badge}>{c.u}</em>}
              </div>
            ))}
          </>
        ) : (
          <>
            <div className={styles.appBar}>
              <h4>Sofi</h4>
              <small>● Disponible · ♪ escuchando música…</small>
            </div>
            <Messages />
            <div className={styles.composer}>Escribe un mensaje…</div>
          </>
        )}
      </div>
    </div>
  );
}

export function DesktopMock() {
  return (
    <div className={styles.win} aria-hidden="true">
      <div className={styles.winBar}>
        <i /><i /><i />
        <span>Oldi Chat</span>
      </div>
      <div className={styles.winBody}>
        <div className={styles.side}>
          {contacts.map((c, i) => (
            <div key={c.n} className={`${styles.contact} ${i === 0 ? styles.active : ""}`}>
              <Avatar name={c.n} color={c.c} st={c.st} />
              <div className={styles.who}>
                <b>{c.n}</b>
              </div>
            </div>
          ))}
        </div>
        <div className={styles.chat}>
          <div className={styles.chatHead}>
            <Avatar name="Sofi" color="#0B5FFF" st="#22c55e" />
            <div>
              <b>Sofi</b>
              <small>♪ escuchando música…</small>
            </div>
          </div>
          <Messages />
          <div className={styles.composer}>Escribe un mensaje…</div>
        </div>
      </div>
    </div>
  );
}
