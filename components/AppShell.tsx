"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NAV } from "@/lib/nav";

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== "/design" && pathname.startsWith(href + "/"));
}

function Nav({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Primary navigation" className="app-nav grouped-nav">
      {NAV.map((g) => {
        const groupActive = g.links.some((l) => isActive(pathname, l.href));
        return (
          <details key={g.label} className="nav-group" open={groupActive || g.label === "Overview"}>
            <summary className={"nav-group-summary" + (groupActive ? " active" : "")}>
              <span>{g.label}</span>
              <span aria-hidden="true" className="nav-group-chevron" />
            </summary>
            <div className="nav-group-links">
              {g.links.map((l) => (
                <Link key={l.href} className={"nav-link" + (isActive(pathname, l.href) ? " active" : "")} href={l.href}>
                  <span>{l.label}</span>
                </Link>
              ))}
            </div>
          </details>
        );
      })}
    </nav>
  );
}

export function AppShell({
  projectName, projects, currentId, children,
}: {
  projectName: string | null;
  projects: { id: string; name: string }[];
  currentId: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const brand = (
    <div className="sidebar-brand"><span>HB</span><strong>HomeBuild</strong></div>
  );
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside aria-label="Application navigation" className="sidebar desktop-sidebar">
        {brand}
        <Nav pathname={pathname} />
        <div className="sidebar-footer"><span className="status-dot" /><span>Owner</span></div>
      </aside>
      <header className="topbar">
        <div className="topbar-project">
          <button aria-expanded={open} aria-label="Open navigation menu" className="mobile-menu-button" type="button" onClick={() => setOpen(true)}>
            <span /><span /><span />
          </button>
          <div className="project-context">
            <form action="/projects/switch" method="post" className="project-switch">
              <select
                name="projectId"
                className="project-chip"
                aria-label="Current house"
                value={currentId ?? ""}
                onChange={(e) => {
                  if (e.target.value === "__new") window.location.href = "/projects/new";
                  else e.currentTarget.form?.requestSubmit();
                }}
              >
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                <option value="__new">+ New house…</option>
              </select>
            </form>
            <span className="topbar-divider">/</span>
            <span className="muted owner-control-label">Owner</span>
          </div>
        </div>
        <div className="topbar-account">
          <span className="muted profile-name">{projectName ? "Owner" : ""}</span>
        </div>
      </header>
      <div aria-hidden={!open} className={"mobile-nav-layer" + (open ? " open" : "")}>
        <button aria-label="Close navigation menu" className="mobile-nav-backdrop" onClick={() => setOpen(false)} />
        <aside aria-label="Mobile navigation" className="mobile-drawer" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>
          <div className="mobile-drawer-header">
            {brand}
            <button aria-label="Close navigation menu" className="drawer-close" type="button" onClick={() => setOpen(false)}>×</button>
          </div>
          <div className="mobile-project-card"><strong>{projectName ?? "No house yet"}</strong><span>Owner</span></div>
          <Nav pathname={pathname} />
        </aside>
      </div>
      <main id="main-content" className="content">{children}</main>
    </div>
  );
}
