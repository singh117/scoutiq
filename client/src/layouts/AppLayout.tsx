import { BarChart3, Bookmark, Compass, FolderKanban, GitCompare, Menu, Moon, Plus, Sparkles, Sun, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { loadTheme, saveTheme, type ThemeMode } from "../utils/preferences";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: BarChart3 },
  { to: "/new", label: "New Research", icon: Sparkles },
  { to: "/library", label: "Library", icon: FolderKanban },
  { to: "/compare", label: "Comparisons", icon: GitCompare },
  { to: "/saved", label: "Saved", icon: Bookmark },
];

export function AppLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());

  const toggleTheme = () => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    saveTheme(next);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-sq-bg text-slate-900 dark:text-sq-primary flex flex-col">
      <header className="no-print sticky top-0 z-30 shrink-0 border-b border-slate-200 dark:border-sq-border bg-white dark:bg-sq-nav">
        <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 font-semibold text-navy-900 dark:text-sq-primary tracking-tight">
              <div className="h-8 w-8 rounded-lg bg-navy-900 dark:bg-sq-elevated dark:border dark:border-sq-border text-white flex items-center justify-center shadow-sm">
                <Compass className="h-4 w-4 text-indigo-300 dark:text-sq-accent" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-semibold tracking-tight text-navy-900 dark:text-sq-primary">ScoutIQ</span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/70 dark:bg-indigo-500/15 dark:text-sq-accent dark:border-indigo-500/30">
                  2.0
                </span>
              </div>
            </Link>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-1 text-sm">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
                const active = pathname === to || (to === "/" && pathname.startsWith("/research"));
                return (
                  <Link
                    key={to}
                    to={to}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors ${
                      active
                        ? "bg-slate-100 text-navy-900 dark:bg-sq-elevated dark:text-sq-primary dark:shadow-[inset_0_0_0_1px_rgba(129,140,248,0.22)]"
                        : "bg-transparent text-slate-600 hover:text-navy-900 hover:bg-slate-50 dark:bg-transparent dark:text-sq-secondary dark:hover:text-sq-primary dark:hover:bg-[#1E293B]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${
                        active ? "text-indigo-600 dark:text-sq-accent" : "text-slate-400 dark:text-sq-muted"
                      }`}
                    />
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-navy-900 dark:border-sq-border dark:bg-sq-elevated dark:text-sq-secondary dark:hover:text-sq-primary dark:hover:border-sq-border-hover transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-sq-accent"
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-sq-warning" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to="/new"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 dark:bg-sq-accent-hover dark:hover:bg-sq-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-sq-accent transition-colors"
            >
              <Plus className="h-4 w-4" />
              New Research
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden inline-flex items-center justify-center rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-navy-900 dark:text-sq-secondary dark:hover:bg-sq-elevated dark:hover:text-sq-primary"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="Mobile"
            className="md:hidden border-t border-slate-200 dark:border-sq-border bg-white dark:bg-sq-nav px-4 py-3 space-y-1"
          >
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
              const active = pathname === to || (to === "/" && pathname.startsWith("/research"));
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    active
                      ? "bg-indigo-50 text-indigo-700 dark:bg-sq-elevated dark:text-sq-accent"
                      : "text-slate-700 hover:bg-slate-50 dark:text-sq-secondary dark:hover:bg-sq-elevated/60 dark:hover:text-sq-primary"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-8 pt-8 pb-12">
        {children}
      </main>
    </div>
  );
}
