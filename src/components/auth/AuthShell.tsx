import Link from "next/link";
import styles from "./auth.module.css";

function Mark({ size }: { size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/chat-3d.webp" alt="" aria-hidden="true" width={size} height={size} draggable={false} />;
}

/** Ventana de login estilo Messenger 2026: limpia, glass sutil, azules. */
export default function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className={styles.screen}>
      <span className={`${styles.blob} ${styles.blob1}`} />
      <span className={`${styles.blob} ${styles.blob2}`} />
      <div className={styles.window}>
        <div className={styles.titlebar}>
          <Link href="/">
            <Mark size={20} /> Oldi Chat
          </Link>
          <span className={styles.controls} aria-hidden="true">
            <i /><i /><i />
          </span>
        </div>
        <div className={styles.body}>
          <div className={styles.avatar}>
            <div className={styles.avatarInner}>
              <Mark size={60} />
            </div>
          </div>
          <h1 className={styles.heading}>{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}
