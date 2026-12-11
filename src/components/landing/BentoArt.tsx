import type { CSSProperties } from "react";
import styles from "./landing.module.css";

/** Micro-ilustraciones CSS para las tarjetas del bento de características. */
export function BentoArt({ kind }: { kind: string }) {
  switch (kind) {
    case "chat":
      return (
        <div className={`${styles.art} ${styles.artChat}`} aria-hidden="true">
          <span className={styles.aIn}>¿Vamos al café? ☕</span>
          <span className={styles.aMe}>¡Voy saliendo!</span>
          <span className={styles.typing}><i /><i /><i /></span>
        </div>
      );
    case "nudge":
      return (
        <div className={`${styles.art} ${styles.artNudge}`} aria-hidden="true">
          <span className={styles.miniWin}><i /><i /><i /></span>
        </div>
      );
    case "map":
      return (
        <div className={`${styles.art} ${styles.artMap}`} aria-hidden="true">
          <span className={styles.pin} style={{ left: "22%", top: "30%" }}>☕</span>
          <span className={styles.pin} style={{ left: "60%", top: "18%" }}>🍽️</span>
          <span className={styles.pin} style={{ left: "45%", top: "58%" }}>🎵</span>
          <span className={styles.me} />
        </div>
      );
    case "wall":
      return (
        <div className={`${styles.art} ${styles.artTags}`} aria-hidden="true">
          <span>#santiago</span><span>#builderday</span><span>#café</span><span>#música</span>
        </div>
      );
    case "poll":
      return (
        <div className={`${styles.art} ${styles.artPoll}`} aria-hidden="true">
          <span style={{ "--w": "72%" } as CSSProperties}>Pizza</span>
          <span style={{ "--w": "45%" } as CSSProperties}>Sushi</span>
          <span style={{ "--w": "20%" } as CSSProperties}>Tacos</span>
        </div>
      );
    case "voice":
      return (
        <div className={`${styles.art} ${styles.artVoice}`} aria-hidden="true">
          <b>▶</b>
          {Array.from({ length: 18 }, (_, i) => (
            <i key={i} style={{ height: `${20 + ((i * 37) % 60)}%`, animationDelay: `${i * 70}ms` }} />
          ))}
        </div>
      );
    case "files":
      return (
        <div className={`${styles.art} ${styles.artFiles}`} aria-hidden="true">
          <span>🖼️ foto.jpg</span><span>📄 plan.pdf</span>
        </div>
      );
    case "interests":
      return (
        <div className={`${styles.art} ${styles.artInterests}`} aria-hidden="true">
          <div className={styles.chips}>
            <span>🎸 Música</span><span>☕ Café</span><span>🏃 Running</span><span>🎮 Gaming</span>
          </div>
          <div className={styles.suggest}>
            <b>🎸</b>
            <span>Indie Santiago<small>12 miembros · 3 intereses en común</small></span>
            <em>Unirme</em>
          </div>
        </div>
      );
    case "games":
      return (
        <div className={`${styles.art} ${styles.artGames}`} aria-hidden="true">
          <span className={styles.pad}>🎮</span>
          <span className={styles.gameTag}>SupaHappiness<small>+ más juegos pronto</small></span>
        </div>
      );
    case "trends":
      return (
        <div className={`${styles.art} ${styles.artTrends}`} aria-hidden="true">
          <span><b>🔥</b>#builderday<small>Tendencia</small></span>
          <span><b>📍</b>Feria en el parque<small>Evento a 800 m</small></span>
          <span className={styles.near}><i /><i /><i /><small>5 personas cerca conectadas</small></span>
        </div>
      );
    default:
      return (
        <div className={`${styles.art} ${styles.artStatus}`} aria-hidden="true">
          <span><i style={{ background: "#22c55e" }} />Disponible</span>
          <span><i style={{ background: "#ef4444" }} />Ocupado</span>
          <span><i style={{ background: "#f59e0b" }} />Ausente</span>
        </div>
      );
  }
}
