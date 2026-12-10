import Link from "next/link";
import styles from "./auth.module.css";

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="am-a" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#0b5fff" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="22" r="9" fill="url(#am-a)" />
      <path d="M6 54c0-11 8-19 18-19s18 8 18 19z" fill="url(#am-a)" />
      <circle cx="44" cy="20" r="7" fill="#0a3d91" opacity=".85" />
      <path d="M32 50c1-9 6-15 13-15s12 6 13 15z" fill="#0a3d91" opacity=".85" />
    </svg>
  );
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
