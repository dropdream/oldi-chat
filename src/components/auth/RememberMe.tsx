"use client";

import { useEffect, useState } from "react";
import styles from "./auth.module.css";

const KEY = "oldi.remember";

export default function RememberMe() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    try {
      setOn(localStorage.getItem(KEY) !== "0");
    } catch {}
  }, []);
  return (
    <label className={styles.check}>
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          setOn(e.target.checked);
          try {
            localStorage.setItem(KEY, e.target.checked ? "1" : "0");
          } catch {}
        }}
      />
      Recordarme
    </label>
  );
}
