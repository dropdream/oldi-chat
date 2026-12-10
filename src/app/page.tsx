import Link from "next/link";
import styles from "@/components/landing/landing.module.css";
import ChatMock from "@/components/landing/ChatMock";
import Dolls, { Doll } from "@/components/landing/Dolls";
import PlacesMap from "@/components/landing/PlacesMap";
import InstallButton from "@/components/landing/InstallButton";

const features = [
  ["💬", "Chat 1:1", "Conversaciones privadas en tiempo real con tus contactos."],
  ["👥", "Grupos", "Crea salas con tus amigos y añade gente cuando quieras."],
  ["⚡", "Zumbidos", "Sacude la ventana de tu amigo para llamar su atención."],
  ["🟢", "Estados y mensaje personal", "Disponible, ausente u ocupado, con tu frase del momento."],
  ["📍", "Lugares cercanos", "Descubre sitios y eventos a tu alrededor y chatea con quien va."],
];

const steps = [
  ["Crea tu cuenta", "Elige tu usuario y tu nombre. Sin complicaciones."],
  ["Añade contactos", "Busca a tus amigos por su usuario y empieza a chatear."],
  ["Chatea y explora", "Zumbidos, grupos y planes en lugares cercanos."],
];

const orbs = [
  { w: 90, l: "6%", t: "18%", d: "0s" },
  { w: 50, l: "44%", t: "8%", d: "1.5s" },
  { w: 130, l: "88%", t: "55%", d: "3s" },
  { w: 36, l: "30%", t: "72%", d: "2s" },
];

export default function Home() {
  return (
    <div className={styles.page}>
      <section className={styles.hero}>
        {orbs.map((o, i) => (
          <span key={i} className={styles.orb} style={{ width: o.w, height: o.w, left: o.l, top: o.t, animationDelay: o.d }} />
        ))}
        <div className={styles.wrap}>
          <nav className={styles.nav}>
            <span className={styles.brand}><Doll color="green" size={34} /> Oldi Chat</span>
            <div className={styles.navLinks}>
              <Link href="/login" className={styles.btnGhost}>Iniciar sesión</Link>
            </div>
          </nav>
          <div className={styles.heroGrid}>
            <div>
              <h1 className={styles.title}>Aquellos chats de siempre, ahora en tu bolsillo.</h1>
              <p className={styles.lead}>
                Oldi Chat revive la magia de la mensajería de los 2000 con vidrio, burbujas y zumbidos. ¿Vienes a charlar?
              </p>
              <div className={styles.cta}>
                <Link href="/signup" className={styles.btnGreen}>Crear cuenta</Link>
                <Link href="/login" className={styles.btn}>Iniciar sesión</Link>
              </div>
            </div>
            <div style={{ position: "relative" }}>
              <ChatMock />
              <div className={styles.dolls}><Dolls /></div>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.section} id="caracteristicas">
        <div className={styles.wrap}>
          <h2 className={styles.h2}>Todo lo que echabas de menos</h2>
          <p className={styles.sub}>Lo mejor de la mensajería clásica con un toque moderno.</p>
          <div className={styles.cards}>
            {features.map(([i, t, d]) => (
              <div key={t} className={`${styles.glass} ${styles.card}`}>
                <div className={styles.icon}>{i}</div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.wrap}>
          <h2 className={styles.h2}>Cómo funciona</h2>
          <p className={styles.sub}>Tres pasos y estás dentro.</p>
          <div className={styles.steps}>
            {steps.map(([t, d], i) => (
              <div key={t} className={`${styles.glass} ${styles.step}`}>
                <div className={styles.num}>{i + 1}</div>
                <h3 style={{ margin: "0 0 4px", color: "#0a4f94" }}>{t}</h3>
                <p style={{ margin: 0, color: "#2d5f87" }}>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.wrap}>
          <div className={styles.places}>
            <div className={styles.map}><PlacesMap /></div>
            <div>
              <h2 className={styles.h2} style={{ textAlign: "left" }}>Lugares cerca de ti</h2>
              <p style={{ color: "#2a6a9c", margin: 0 }}>
                Encuentra cafés, parques y locales a tu alrededor, mira los eventos y únete al chat del plan.
              </p>
              <ul className={styles.list}>
                <li>☕ Café Aurora — quedada de las 18:00</li>
                <li>🌳 Parque Bicentenario — picnic retro</li>
                <li>🎵 Sala Neón — noche de música 2000s</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.wrap}>
          <div className={`${styles.glass} ${styles.pwa}`}>
            <h2 className={styles.h2}>Instálala en tu teléfono</h2>
            <p className={styles.sub} style={{ marginBottom: 20 }}>
              Oldi Chat es una app web instalable: ábrela desde tu pantalla de inicio como cualquier otra app.
            </p>
            <InstallButton />
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={styles.wrap}>
          <p style={{ margin: "0 0 6px" }}>
            Código en <a href="https://github.com/dropdream/oldi-chat" target="_blank" rel="noopener noreferrer">github.com/dropdream/oldi-chat</a>
          </p>
          <p style={{ margin: 0 }}>Hecho en Supabase Builder Day Santiago</p>
        </div>
      </footer>
    </div>
  );
}
