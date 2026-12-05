import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { effectiveDark, useApp } from '../state';
import { Footer } from './Disclaimer';
import { Home, List, Logo, Moon, Plus, Sun, User } from './Icons';

export function ThemeToggle() {
  const { setTheme } = useApp();
  const [dark, setDark] = useState(effectiveDark());
  return (
    <button className="icon-btn" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => { setTheme(dark ? 'light' : 'dark'); setDark(!dark); }}>
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}

function ViewingBanner({ email }: { email: string }) {
  const exit = async () => {
    await fetch('/api/admin/view-as/stop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    window.location.href = '/admin';
  };
  return (
    <div className="viewing-banner" role="status">
      Viewing as <b>{email}</b> · read-only
      <button onClick={exit}>Exit</button>
    </div>
  );
}

export function Layout() {
  const { me } = useApp();
  const onLog = useLocation().pathname === '/log';
  return (
    <div className="shell">
      {me?.viewingAs && <ViewingBanner email={me.email} />}
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand"><Logo /><span>Regret<span className="brand-accent">Folio</span></span></Link>
          <nav className="topnav" aria-label="Main">
            <NavLink to="/" end>Dashboard</NavLink>
            <NavLink to="/regrets">All regrets</NavLink>
            <NavLink to="/settings">Settings</NavLink>
            {me?.plan === 'free' && <NavLink to="/pro" className={({ isActive }) => 'nav-pro' + (isActive ? ' active' : '')}>Pro</NavLink>}
            {me?.isAdmin && <NavLink to="/admin">Admin</NavLink>}
          </nav>
          <div className="spacer mobile-only" />
          {me?.plan === 'free' && <NavLink to="/pro" className="mobile-only admin-mini nav-pro">Pro</NavLink>}
          {me?.isAdmin && <NavLink to="/admin" className="mobile-only admin-mini">Admin</NavLink>}
          <ThemeToggle />
          <Link to="/settings" className="icon-btn mobile-only" aria-label="Account and settings"><User /></Link>
          <Link to="/log" className="btn btn-primary desktop-only" style={{ height: 44 }}><Plus size={16} />Log a regret</Link>
        </div>
      </header>
      <main className="content"><Outlet /></main>
      <Footer cta={!!me} />
      {!onLog && <nav className="bottomnav mobile-only" aria-label="Main">
        <NavLink to="/" end className="icon-btn" aria-label="Home"><Home /></NavLink>
        <Link to="/log" className="btn btn-primary"><Plus />Log a regret</Link>
        <NavLink to="/regrets" className="icon-btn" aria-label="All regrets"><List /></NavLink>
      </nav>}
    </div>
  );
}

// Header and footer for public pages when nobody is signed in.
export function PublicShell() {
  return (
    <div className="shell">
      <header className="topbar"><div className="topbar-inner">
        <Link to="/" className="brand"><Logo /><span>Regret<span className="brand-accent">Folio</span></span></Link><div className="spacer" style={{ flex: 1 }} /><ThemeToggle />
        <Link to="/login" className="btn btn-primary" style={{ height: 40 }}>Sign in</Link>
      </div></header>
      <main className="content"><Outlet /></main>
      <Footer />
    </div>
  );
}
