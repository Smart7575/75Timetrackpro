import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Clock, 
  Briefcase, 
  Calendar, 
  FileText, 
  BarChart3, 
  Settings, 
  LogOut, 
  Menu, 
  X,
  Play,
  Square,
  ChevronRight,
  Layers
} from 'lucide-react';
import { auth } from '../../firebase';
import { signOut } from 'firebase/auth';
import { cn } from '../../lib/utils';
import { useTimer } from '../../hooks/useTimer';

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const location = useLocation();
  const navigate = useNavigate();
  const { activeTimer, stopTimer, formatTime } = useTimer();

  const navItems = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Tijdregister', path: '/register', icon: Clock },
    { name: 'Projecten & Activiteiten', path: '/projects', icon: Briefcase },
    { name: 'Kerntaken', path: '/core-tasks', icon: Layers },
    { name: 'Agenda', path: '/agenda', icon: Calendar },
    { name: 'Rapportages', path: '/reports', icon: BarChart3 },
    { name: 'Instellingen', path: '/settings', icon: Settings },
  ];

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/login');
  };

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Sidebar */}
      <aside 
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0",
          !isSidebarOpen && "-translate-x-full lg:w-20"
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="flex items-center justify-between h-16 px-4 border-bottom border-slate-200 dark:border-slate-800">
            <div className={cn("flex items-center gap-2 overflow-hidden transition-all", !isSidebarOpen && "lg:hidden")}>
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold">T</div>
              <span className="font-bold text-xl tracking-tight">TimeTrack Pro</span>
            </div>
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 lg:block hidden"
            >
              {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.name}
                  to={item.path}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-lg transition-colors group",
                    isActive 
                      ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400" 
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  )}
                >
                  <item.icon size={20} className={cn(isActive ? "text-blue-600 dark:text-blue-400" : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300")} />
                  <span className={cn("font-medium transition-opacity", !isSidebarOpen && "lg:opacity-0 lg:hidden")}>
                    {item.name}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Active Timer Mini-Widget */}
          {activeTimer && isSidebarOpen && (
            <div className="mx-4 mb-4 p-3 bg-blue-600 rounded-xl text-white shadow-lg shadow-blue-500/20">
              <div className="text-xs font-medium opacity-80 mb-1 uppercase tracking-wider">Actieve Timer</div>
              <div className="text-lg font-mono font-bold mb-2">{formatTime(activeTimer.elapsed)}</div>
              <div className="text-sm font-medium truncate mb-3">{activeTimer.projectName}</div>
              <button 
                onClick={stopTimer}
                className="w-full py-2 bg-white/20 hover:bg-white/30 rounded-lg flex items-center justify-center gap-2 transition-colors"
              >
                <Square size={14} fill="currentColor" />
                Stop Timer
              </button>
            </div>
          )}

          {/* User Profile / Logout */}
          <div className="p-4 border-t border-slate-200 dark:border-slate-800">
            <button 
              onClick={handleLogout}
              className={cn(
                "flex items-center gap-3 w-full px-3 py-2 text-slate-600 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-colors",
                !isSidebarOpen && "lg:justify-center"
              )}
            >
              <LogOut size={20} />
              <span className={cn("font-medium", !isSidebarOpen && "lg:hidden")}>Uitloggen</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 lg:px-8 shrink-0">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu size={20} />
            </button>
            <h1 className="text-lg font-semibold text-slate-800 dark:text-slate-200">
              {navItems.find(item => item.path === location.pathname)?.name || 'TimeTrack Pro'}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            {/* Quick Actions or Notifications could go here */}
            <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded-full text-sm font-medium text-slate-600 dark:text-slate-300">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              Online
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-8">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
