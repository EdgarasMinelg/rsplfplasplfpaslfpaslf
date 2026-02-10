import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Clipboard, Users, BarChart, LogOut, User, Database, Car, FileText, Video, History } from 'lucide-react';
import { Sidebar, SidebarBody, SidebarLink } from '../ui/Sidebar';
import { useAuth } from '../../lib/auth/AuthContext';
import { cn } from '../../lib/utils';
import logoImage from '/src/assets/images/rslogomainapp.png';

interface DashboardLayoutProps {
  children: React.ReactNode;
  role: 'operative' | 'manager';
}

export function DashboardLayout({ children, role }: DashboardLayoutProps) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const { logout } = useAuth();

  const managerNavItems = [
    {
      label: 'Dashboard',
      href: '/manager',
      icon: <Home className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Users',
      href: '/manager/users',
      icon: <Users className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Jobs',
      href: '/manager/jobs',
      icon: <Clipboard className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Liveboard',
      href: '/manager/liveboard',
      icon: <BarChart className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Parking',
      href: '/manager/parking',
      icon: <Car className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Code Table',
      href: '/manager/code-table',
      icon: <Database className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'P&P',
      href: '/documents',
      icon: <FileText className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Archive',
      href: '/manager/archive',
      icon: <Video className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Account',
      href: '/manager/account',
      icon: <User className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
  ];

  const operativeNavItems = [
    {
      label: 'Dashboard',
      href: '/operative',
      icon: <Home className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'My Jobs',
      href: '/operative/jobs',
      icon: <Clipboard className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Parking',
      href: '/operative/parking',
      icon: <Car className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'P&P',
      href: '/documents',
      icon: <FileText className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Archive',
      href: '/operative/archive',
      icon: <Video className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Past Jobs',
      href: '/operative/past-jobs',
      icon: <History className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
    {
      label: 'Account',
      href: '/operative/account',
      icon: <User className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />,
    },
  ];

  const navItems = role === 'manager' ? managerNavItems : operativeNavItems;

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  return (
    // Remove solid bg so global dotted background is visible
    <div className="min-h-screen flex flex-col md:flex-row safe-area">
      <Sidebar open={open} setOpen={setOpen}>
        <SidebarBody className="justify-between gap-10">
          <div className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden">
            <Link
              to={role === 'manager' ? '/manager' : '/operative'}
              className="font-normal flex items-center space-x-3 text-base md:text-sm text-foreground py-2 md:py-1 relative z-20"
            >
              <img src={logoImage} alt="RSC App" className="h-8 w-8" />
              <span className="font-medium whitespace-pre">RSC App</span>
            </Link>
            <div className="mt-8 flex flex-col gap-4 md:gap-2">
              {navItems.map((link, idx) => (
                <SidebarLink
                  key={idx}
                  link={link}
                  className={cn(
                    "min-h-[48px] md:min-h-0 text-base md:text-sm",
                    location.pathname === link.href ? "text-primary" : ""
                  )}
                />
              ))}
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center justify-start gap-3 rounded-lg hover:bg-muted px-2 py-2 transition-colors w-full text-foreground text-base md:text-sm"
          >
            <LogOut className="text-foreground h-6 w-6 md:h-5 md:w-5 flex-shrink-0" />
            <span className="whitespace-pre opacity-0 group-hover/sidebar:opacity-100 transition-opacity">
              Log Out
            </span>
          </button>
        </SidebarBody>
      </Sidebar>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-auto">
        <div className="container mx-auto px-4 py-6 md:p-6 max-w-7xl flex-1 flex flex-col">
          {children}
        </div>
      </div>
    </div>
  );
}

export default DashboardLayout;