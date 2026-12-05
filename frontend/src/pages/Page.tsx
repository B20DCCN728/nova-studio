import { motion } from "motion/react";
import type { ReactNode } from "react";

const supportsVT = typeof document !== "undefined" && "startViewTransition" in document;

/** Page wrapper. When the browser has View Transitions, route changes animate natively
 * (see ::view-transition rules in styles.css); otherwise Motion provides a fade-up. */
export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  if (supportsVT) return <div className={`page ${className}`}>{children}</div>;
  return (
    <motion.div className={`page ${className}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </motion.div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1 className="display">{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </header>
  );
}
