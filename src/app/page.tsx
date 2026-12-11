import Link from "next/link";
import { Plus_Jakarta_Sans } from "next/font/google";
import styles from "@/components/landing/landing.module.css";
import { ChatEmoji } from "@/components/landing/ChatEmoji";
import { DesktopMock, PhoneMock } from "@/components/landing/Mockups";
import PlacesMap from "@/components/landing/PlacesMap";
import InstallButton from "@/components/landing/InstallButton";
import Reveal from "@/components/landing/Reveal";
import { BentoArt } from "@/components/landing/BentoArt";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"] });

const bento = [
  ["chat", "💬", "Chat en tiempo real", "Mensajes 1:1 y grupos que llegan al instante, con indicador de escritura."],
  ["nudge", "⚡", "Zumbidos", "Sacude la ventana de tu amigo para llamar su atención."],
  ["wall", "#️⃣", "Muro con hashtags", "Publica, comparte y sigue lo que pasa con #hashtags."],
  ["map", "📍", "Lugares cercanos", "Mapa con cafés, restaurantes y eventos, cada uno con su chat."],
  ["poll", "📊", "Encuestas y sorteos", "Decide el plan del grupo en segundos."],
  ["voice", "🎙️", "Notas de voz", "Cuando escribir no basta, mándalo en audio."],
  ["files", "📎", "Adjuntos", "Fotos y archivos directo en la conversación."],
  ["status", "🟢", "Estados y mensaje personal", "Disponible, ocupado o ausente, con tu frase del momento."],
  ["interests", "✨", "Intereses y grupos para ti", "Define tus intereses en tu perfil y Oldi te sugiere chats grupales afines. Los grupos también definen los suyos."],
  ["music", "🎵", "Estoy escuchando", "Conecta Spotify y tus contactos ven la canción que suena, como el viejo «Lo que escucho». Tú decides si se muestra."],
  ["games", "🎮", "Juegos en el chat", "Juega SupaHappiness con tus amigos sin salir de la conversación. Más juegos pronto."],
  ["trends", "🔥", "Muro vivo", "Tendencias, eventos cerca y personas cerca conectadas, todo en tu muro."],
] as const;

const soon = [
  ["▶️", "YouTube y otras apps", "Mostrar también lo que ves o escuchas en YouTube y más apps, con la app de PC o una extensión."],
  ["📱", "App nativa para celular", "Oldi Chat nativo para iOS y Android, con notificaciones push."],
  ["💻", "App nativa para PC", "Una ventana de escritorio de verdad para Windows y macOS."],
];

const stats = [
  ["$0", "para siempre"],
  ["0", "anuncios"],
  ["100%", "código abierto"],
  ["PWA", "instalable en segundos"],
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
  ["¿Oldi Chat es gratis?", "Sí, y siempre lo será. No hay planes de pago ni anuncios: crea tu cuenta con usuario y contraseña y empieza a chatear."],
  ["¿Habrá apps nativas?", "Sí, están en camino: app para iOS y Android, y app de escritorio para Windows y macOS. Mientras tanto, instala la PWA."],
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
          <span className={`${styles.blob} ${styles.blob3}`} />
          <span className={styles.grid} />
        </div>
        <div className={styles.wrap}>
          <nav className={styles.nav}>
            <Link href="/" className={styles.brand}>
              <ChatEmoji size={34} /> Oldi Chat
            </Link>
            <div className={styles.navLinks}>
              <a href="#caracteristicas" className={styles.link}>Características</a>
              <a href="#lugares" className={styles.link}>Lugares</a>
              <a href="#precio" className={styles.link}>Precio</a>
              <a href="#faq" className={styles.link}>Preguntas</a>
              <Link href="/login" className={`${styles.btnWhite} ${styles.navCta}`}>Iniciar sesión</Link>
            </div>
          </nav>
          <div className={styles.heroGrid}>
            <div>
              <div className={styles.pills}>
                <span className={styles.pill}><i /> Messenger, reimaginado en 2026</span>
                <span className={`${styles.pill} ${styles.pillFree}`}>✦ Siempre gratis</span>
              </div>
              <h1 className={styles.title}>El chat de siempre, <span className={styles.grad}>hecho de nuevo.</span></h1>
              <p className={styles.lead}>
                Chats en tiempo real, grupos, zumbidos y planes en lugares cercanos. La magia de los viejos mensajeros, con un diseño limpio y moderno.
              </p>
              <div className={styles.cta}>
                <Link href="/signup" className={styles.btnWhite}>Crear cuenta gratis</Link>
                <Link href="/login" className={styles.btnGhost}>Iniciar sesión</Link>
                <div className={styles.ctaTertiary}><InstallButton className={styles.btnLink} /></div>
              </div>
              <p className={styles.heroNote}>Gratis para siempre · Sin anuncios · Móvil y escritorio</p>
            </div>
            <div className={styles.heroVisual}>
              <div className={styles.heroDesk} aria-hidden="true"><DesktopMock /></div>
              <span className={`${styles.emo} ${styles.emo1}`} aria-hidden="true">😄</span>
              <span className={`${styles.emo} ${styles.emo2}`} aria-hidden="true">💙</span>
              <span className={`${styles.emo} ${styles.emo3}`} aria-hidden="true"><ChatEmoji size={56} /></span>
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

      <div className={styles.stack}>
        <div className={styles.wrap}>
          <span>Hecho con</span>
          <b>Supabase</b><i>·</i><b>Vercel</b><i>·</i><b>Next.js</b><i>·</i><b>Realtime</b><i>·</i><b>PWA</b>
        </div>
      </div>

      <section className={styles.section} id="caracteristicas">
        <div className={styles.wrap}>
          <span className={styles.eyebrow}>Características</span>
          <h2 className={styles.h2} data-reveal>Todo lo que echabas de menos</h2>
          <p className={styles.sub}>Lo mejor de la mensajería clásica con un diseño pensado para hoy.</p>
          <div className={styles.bento}>
            {bento.map(([k, i, t, d]) => (
              <div key={k} className={`${styles.bCard} ${styles["b_" + k]}`} data-reveal>
                <BentoArt kind={k} />
                <h3><span aria-hidden="true">{i}</span> {t}</h3>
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

      <section className={styles.statsBand}>
        <div className={`${styles.wrap} ${styles.stats}`}>
          {stats.map(([n, l]) => (
            <div key={l} data-reveal><b>{n}</b><span>{l}</span></div>
          ))}
        </div>
      </section>

      <section className={styles.section} id="precio">
        <div className={styles.wrap}>
          <span className={styles.eyebrow}>Precio</span>
          <h2 className={styles.h2}>Gratis para siempre</h2>
          <p className={styles.sub}>Sin planes de pago, sin anuncios, sin letra chica. Oldi Chat es y será gratis.</p>
          <div className={styles.price} data-reveal>
            <div className={styles.priceHead}>
              <ChatEmoji size={64} />
              <div><b>Oldi Chat</b><span>Todo incluido</span></div>
            </div>
            <div className={styles.priceTag}><b>$0</b><span>/ para siempre</span></div>
            <ul>
              <li>Chats 1:1 y grupos ilimitados</li>
              <li>Zumbidos, estados y mensaje personal</li>
              <li>Lugares, eventos, muro, encuestas y sorteos</li>
              <li>Notas de voz y adjuntos</li>
              <li>Grupos sugeridos por intereses y juegos en el chat</li>
              <li>App instalable en móvil y escritorio</li>
            </ul>
            <Link href="/signup" className={styles.btnPrimary}>Crear cuenta gratis</Link>
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.alt}`} id="proximamente">
        <div className={styles.wrap}>
          <span className={styles.eyebrow}>Próximamente</span>
          <h2 className={styles.h2}>Lo que viene</h2>
          <p className={styles.sub}>Seguimos construyendo. Esto llega pronto a Oldi Chat.</p>
          <div className={styles.soon}>
            {soon.map(([i, t, d]) => (
              <div key={t} className={styles.soonCard} data-reveal>
                <span className={styles.soonBadge}>Próximamente</span>
                <div className={styles.soonIcon} aria-hidden="true">{i}</div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={`${styles.section} ${styles.glassBand}`}>
        <div className={styles.wrap}>
          <span className={styles.eyebrow}>Testimonios</span>
          <h2 className={styles.h2}>La gente ya está chateando</h2>
          <p className={styles.sub}>Opiniones de ejemplo de quienes probaron Oldi Chat.</p>
          <div className={styles.quotes}>
            {quotes.map(([q, n, r]) => (
              <figure key={n} className={styles.quote} style={{ margin: 0 }} data-reveal>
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
          <div className={styles.final} data-reveal>
            <svg className={styles.finalWaves} viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 120C200 60 400 180 600 120s400-60 600 0V200H0Z" fill="rgba(255,255,255,.10)" />
              <path d="M0 150C220 100 420 200 640 150s380-50 560-10V200H0Z" fill="rgba(255,255,255,.12)" />
            </svg>
            <h2>¿Vienes a charlar?</h2>
            <p>Crea tu cuenta gratis en segundos o instala la app en tu teléfono.</p>
            <div className={styles.cta}>
              <Link href="/signup" className={styles.btnWhite}>Crear cuenta</Link>
              <Link href="/login" className={styles.btnGhost}>Iniciar sesión</Link>
              <div className={styles.ctaTertiary}><InstallButton className={styles.btnLink} /></div>
            </div>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footGrid}`}>
          <div>
            <Link href="/" className={styles.footBrand}><ChatEmoji size={30} /> Oldi Chat</Link>
            <p>Messenger, reimaginado en 2026. Siempre gratis.</p>
          </div>
          <div>
            <h4>Producto</h4>
            <a href="#caracteristicas">Características</a>
            <a href="#lugares">Lugares</a>
            <a href="#precio">Precio</a>
            <a href="#proximamente">Próximamente</a>
          </div>
          <div>
            <h4>Cuenta</h4>
            <Link href="/signup">Crear cuenta</Link>
            <Link href="/login">Iniciar sesión</Link>
            <a href="#faq">Preguntas</a>
          </div>
          <div>
            <h4>Proyecto</h4>
            <a href="https://github.com/dropdream/oldi-chat" target="_blank" rel="noopener noreferrer">Código en GitHub</a>
            <span>Hecho en Supabase Builder Day Santiago</span>
          </div>
        </div>
        <div className={`${styles.wrap} ${styles.footRow}`}>
          <span>© 2026 Oldi Chat · Hecho con Supabase + Vercel</span>
          <a href="https://github.com/dropdream/oldi-chat" target="_blank" rel="noopener noreferrer">github.com/dropdream/oldi-chat</a>
        </div>
      </footer>
      <Reveal />
    </div>
  );
}
