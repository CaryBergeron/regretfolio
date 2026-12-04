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

export function Layout() {
  const { me } = useApp();
  const onLog = useLocation().pathname === '/log';
  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand"><Logo />RegretFolio</Link>
          <nav className="topnav" aria-label="Main">
            <NavLink to="/" end>Dashboard</NavLink>
            <NavLink to="/regrets">All regrets</NavLink>
            <NavLink to="/settings">Settings</NavLink>
            {me?.isAdmin && <NavLink to="/admin">Admin</NavLink>}
          </nav>
          <div className="spacer mobile-only" />
          {me?.isAdmin && <NavLink to="/admin" className="mobile-only admin-mini">Admin</NavLink>}
          <ThemeToggle />
          <Link to="/settings" className="icon-btn mobile-only" aria-label="Account and settings"><User /></Link>
          <Link to="/log" className="btn btn-primary desktop-only" style={{ height: 44 }}><Plus size={16} />Log a regret</Link>
        </div>
      </header>
      <main className="content"><Outlet /></main>
      <Footer />
      {!onLog && <nav className="bottomnav mobile-only" aria-label="Main">
        <NavLink to="/" end className="icon-btn" aria-label="Home"><Home /></NavLink>
        <Link to="/log" className="btn btn-primary"><Plus />Log a regret</Link>
        <NavLink to="/regrets" className="icon-btn" aria-label="All regrets"><List /></NavLink>
      </nav>}
    </div>
  );
}
