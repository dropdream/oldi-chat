import Link from "next/link";
import { Plus_Jakarta_Sans } from "next/font/google";
import styles from "@/components/landing/landing.module.css";
import { ChatEmoji } from "@/components/landing/ChatEmoji";
import { DesktopMock, PhoneMock } from "@/components/landing/Mockups";
import PlacesMap from "@/components/landing/PlacesMap";
import InstallButton from "@/components/landing/InstallButton";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

const features = [
  ["💬", "Chat 1:1 en tiempo real", "Conversaciones privadas que llegan al instante, sin recargar nada."],
  ["👥", "Grupos", "Crea salas con tus amigos y añade gente cuando quieras."],
  ["⚡", "Zumbidos", "Sacude la ventana de tu amigo para llamar su atención."],
  ["🟦", "Estados y mensaje personal", "Disponible, ausente u ocupado, con tu frase del momento."],
  ["📍", "Lugares cercanos", "Mapa con restaurantes, cafés y eventos a tu alrededor."],
  ["🎟️", "Eventos con chat grupal", "Únete a un plan y conversa con todos los que van."],
];

const steps = [
  ["Crea tu cuenta", "Elige tu usuario y tu nombre. Sin correos de confirmación."],
  ["Añade contactos", "Busca a tus amigos por su usuario y empieza a chatear."],
  ["Chatea y explora", "Zumbidos, grupos y planes en lugares cercanos."],
];

const quotes = [
  ["Volví a sentir lo de esperar el zumbido de mis amigos. Pero rápido y bonito.", "Camila R.", "Estudiante"],
  ["Los lugares cercanos me salvaron el fin de semana: encontré un plan y su chat.", "Matías G.", "Diseñador"],
  ["Se instala como app y va fluido. Mi grupo del curso ya no usa otra cosa.", "Sofía L.", "Desarrolladora"],
];

const faqs = [
  ["¿Oldi Chat es gratis?", "Sí. Solo crea tu cuenta con usuario y contraseña y empieza a chatear."],
  ["¿Tengo que descargar algo?", "No. Es una app web instalable (PWA): ábrela en el navegador y pulsa «Instalar app» para tenerla en tu pantalla de inicio."],
  ["¿Cómo funcionan los zumbidos?", "Desde cualquier chat puedes enviar un zumbido y la ventana de tu contacto se sacude, como en los viejos tiempos."],
  ["¿Qué son los lugares cercanos?", "Un mapa con restaurantes, cafés y eventos de tu zona. Puedes unirte al chat grupal de cada evento."],
  ["¿Dónde está el código?", "Es abierto: github.com/dropdream/oldi-chat. Hecho con Supabase y Vercel."],
];

const places = [
  ["☕", "Café Aurora", "Quedada · 18:00"],
  ["🍽️", "Restaurante Costanera", "Cena grupal · 20:30"],
  ["🎵", "Sala Neón", "Noche de música · 22:00"],
];

export default function Home() {
  return (
    <div className={`${styles.page} ${jakarta.className}`}>
      <section className={styles.hero}>
        <div className={styles.heroBg}>
          <span className={`${styles.blob} ${styles.blob1}`} />
          <span className={`${styles.blob} ${styles.blob2}`} />
        </div>
        <div className={styles.wrap}>
          <nav className={styles.nav}>
            <Link href="/" className={styles.brand}>
              <ChatEmoji size={34} /> Oldi Chat
            </Link>
            <div className={styles.navLinks}>
              <a href="#caracteristicas" className={styles.link}>Características</a>
              <a href="#lugares" className={styles.link}>Lugares</a>
              <a href="#faq" className={styles.link}>Preguntas</a>
              <Link href="/login" className={`${styles.btnWhite} ${styles.navCta}`}>Iniciar sesión</Link>
            </div>
          </nav>
          <div className={styles.heroGrid}>
            <div>
              <span className={styles.pill}><i /> Messenger, reimaginado en 2026</span>
              <h1 className={styles.title}>El chat de siempre, <span>hecho de nuevo.</span></h1>
              <p className={styles.lead}>
                Chats en tiempo real, grupos, zumbidos y planes en lugares cercanos. La magia de los viejos mensajeros, con un diseño limpio y moderno.
              </p>
              <div className={styles.cta}>
                <Link href="/signup" className={styles.btnWhite}>Crear cuenta gratis</Link>
                <Link href="/login" className={styles.btnGhost}>Iniciar sesión</Link>
                <div className={styles.ctaTertiary}><InstallButton className={styles.btnLink} /></div>
              </div>
              <p className={styles.heroNote}>Gratis · Sin descargas · Funciona en móvil y escritorio</p>
            </div>
            <div className={styles.heroVisual}>
              <div className={`${styles.floatCard} ${styles.fc1}`}>
                <span className={styles.fcIcon}>⚡</span>
                <span>Zumbido<small>Sofi te llama la atención</small></span>
              </div>
              <PhoneMock view="chat" />
              <div className={`${styles.floatCard} ${styles.fc2}`}>
                <span className={styles.fcIcon}>📍</span>
                <span>Café Aurora<small>3 amigos van hoy</small></span>
              </div>
            </div>
          </div>
        </div>
        <svg className={styles.wave} viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 60C240 120 480 0 720 40s480 70 720 10V110H0Z" fill="#fff" />
        </svg>
      </section>

      <section className={styles.section} id="caracteristicas">
        <div className={styles.wrap}>
          <span className={styles.eyebrow}>Características</span>
          <h2 className={styles.h2}>Todo lo que echabas de menos</h2>
          <p className={styles.sub}>Lo mejor de la mensajería clásica con un diseño pensado para hoy.</p>
          <div className={styles.cards}>
            {features.map(([i, t, d]) => (
              <div key={t} className={styles.card}>
                <div className={styles.icon}>{i}</div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.alt}`}>
        <div className={`${styles.wrap} ${styles.split}`}>
          <div className={styles.left}>
            <span className={styles.eyebrow}>Cómo funciona</span>
            <h2 className={styles.h2}>Tres pasos y estás dentro</h2>
            <div className={styles.steps}>
              {steps.map(([t, d], i) => (
                <div key={t} className={styles.step}>
                  <div className={styles.num}>{i + 1}</div>
                  <div>
                    <h3>{t}</h3>
                    <p>{d}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className={styles.stage}>
            <PhoneMock view="list" small />
          </div>
        </div>
      </section>

      <section className={styles.section} id="lugares">
        <div className={`${styles.wrap} ${styles.split}`}>
          <div className={styles.map}><PlacesMap /></div>
          <div className={styles.left}>
            <span className={styles.eyebrow}>Lugares y eventos</span>
            <h2 className={styles.h2}>Descubre planes cerca de ti</h2>
            <p className={styles.sub}>Encuentra restaurantes, cafés y eventos en el mapa, y únete al chat grupal del plan.</p>
            <ul className={styles.list}>
              {places.map(([i, t, d]) => (
                <li key={t}>
                  <span className={styles.liIcon}>{i}</span>
                  <span>{t}<small>{d}</small></span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.alt}`}>
        <div className={styles.wrap}>
          <span className={styles.eyebrow}>La app</span>
          <h2 className={styles.h2}>En tu móvil y en tu escritorio</h2>
          <p className={styles.sub}>La misma experiencia fluida en cualquier pantalla.</p>
          <div className={styles.gallery}>
            <div><PhoneMock view="list" small /><p>Contactos y estados</p></div>
            <div><PhoneMock view="chat" small /><p>Chat y zumbidos</p></div>
            <div style={{ alignSelf: "center", flex: "1 1 420px", maxWidth: 560 }}><DesktopMock /><p>En escritorio</p></div>
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.wrap}>
          <span className={styles.eyebrow}>Testimonios</span>
          <h2 className={styles.h2}>La gente ya está chateando</h2>
          <p className={styles.sub}>Opiniones de ejemplo de quienes probaron Oldi Chat.</p>
          <div className={styles.quotes}>
            {quotes.map(([q, n, r]) => (
              <figure key={n} className={styles.quote} style={{ margin: 0 }}>
                <div className={styles.stars}>★★★★★</div>
                <p>«{q}»</p>
                <figcaption className={styles.person}>
                  <ChatEmoji size={40} />
                  <span>{n}<small>{r}</small></span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.alt}`} id="faq">
        <div className={styles.wrap}>
          <span className={styles.eyebrow}>FAQ</span>
          <h2 className={styles.h2}>Preguntas frecuentes</h2>
          <p className={styles.sub}>Lo que más nos preguntan.</p>
          <div className={styles.faq}>
            {faqs.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.wrap}>
          <div className={styles.final}>
            <h2>¿Vienes a charlar?</h2>
            <p>Crea tu cuenta en segundos o instala la app en tu teléfono.</p>
            <div className={styles.cta}>
              <Link href="/signup" className={styles.btnWhite}>Crear cuenta</Link>
              <Link href="/login" className={styles.btnGhost}>Iniciar sesión</Link>
              <div className={styles.ctaTertiary}><InstallButton className={styles.btnLink} /></div>
            </div>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footRow}`}>
          <span>Hecho en Supabase Builder Day Santiago con Supabase + Vercel</span>
          <a href="https://github.com/dropdream/oldi-chat" target="_blank" rel="noopener noreferrer">
            github.com/dropdream/oldi-chat
          </a>
        </div>
      </footer>
    </div>
  );
}
