import styles from "./landing.module.css";

export default function ChatMock() {
  return (
    <div className={`${styles.glass} ${styles.chatWin}`} aria-hidden="true">
      <div className={styles.chatBar}>
        <span>Sofi — Conversación</span>
        <span className={styles.dots}><i /><i /><i /></span>
      </div>
      <div className={styles.chatHead}>
        <span className={styles.status} />
        <div>
          <strong>Sofi ✨</strong>
          <div style={{ fontSize: ".8rem", color: "#4a7da6" }}>♪ escuchando música de los 2000…</div>
        </div>
      </div>
      <div className={styles.msgs}>
        <div className={styles.bubble}>¡Holaaa! ¿Te acuerdas de esto? 😄</div>
        <div className={`${styles.bubble} ${styles.bubbleMe}`}>Obvio. ¿Quedamos en el parque a las 6?</div>
        <div className={styles.nudge}>⚡ Sofi te ha enviado un zumbido</div>
        <div className={styles.bubble}>¡Vale, voy! 📍</div>
      </div>
    </div>
  );
}
