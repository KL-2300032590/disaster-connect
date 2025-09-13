import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { 
  FiHome, 
  FiMapPin, 
  FiFileText, 
  FiAlertTriangle, 
  FiUser, 
  FiBarChart2, // Corrected from FiBarChart3
  FiShield,
  FiX
} from 'react-icons/fi';

const MobileMenu = ({ isOpen, onClose, user, isGovernmentRoute }) => {
  const location = useLocation();

  const citizenNavItems = [
    { name: 'Dashboard', href: '/app/dashboard', icon: FiHome },
    { name: 'Report Disaster', href: '/app/report', icon: FiMapPin },
    { name: 'View Reports', href: '/app/reports', icon: FiFileText },
    { name: 'Alerts', href: '/app/alerts', icon: FiAlertTriangle },
    { name: 'Profile', href: '/app/profile', icon: FiUser },
  ];

  const governmentNavItems = [
    { name: 'Dashboard', href: '/app/dashboard', icon: FiHome },
    { name: 'Government Panel', href: '/app/government', icon: FiShield },
    { name: 'Analytics', href: '/app/analytics', icon: FiBarChart2 }, // Corrected from FiBarChart3
    { name: 'View Reports', href: '/app/reports', icon: FiFileText },
    { name: 'Alerts', href: '/app/alerts', icon: FiAlertTriangle },
    { name: 'Profile', href: '/app/profile', icon: FiUser },
  ];

  const navItems = user?.role === 'government' || user?.role === 'admin' 
    ? governmentNavItems 
    : citizenNavItems;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      {/* Overlay */}
      <div 
        className="fixed inset-0 bg-gray-600 bg-opacity-75"
        onClick={onClose}
      />

      {/* Menu */}
      <div className="fixed inset-y-0 right-0 w-64 bg-white shadow-lg">
        <div className="flex items-center justify-between h-16 px-6 border-b border-gray-200">
          <h1 className="text-xl font-bold text-gray-900">
            Menu
          </h1>
          <button
            type="button"
            className="p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100"
            onClick={onClose}
          >
            <FiX className="h-6 w-6" />
          </button>
        </div>

        <nav className="mt-6 px-3">
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href;
              
              return (
                <NavLink
                  key={item.name}
                  to={item.href}
                  className={`
                    group flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors duration-200
                    ${isActive
                      ? 'bg-blue-100 text-blue-700'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }
                  `}
                  onClick={onClose}
                >
                  <Icon className={`
                    mr-3 h-5 w-5 flex-shrink-0
                    ${isActive ? 'text-blue-700' : 'text-gray-400 group-hover:text-gray-500'}
                  `} />
                  {item.name}
                </NavLink>
              );
            })}
          </div>

          {/* User info */}
          <div className="mt-8 pt-6 border-t border-gray-200">
            <div className="flex items-center px-3">
              <div className="h-10 w-10 rounded-full bg-blue-500 flex items-center justify-center">
                <span className="text-sm font-medium text-white">
                  {user?.name?.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="ml-3">
                <p className="text-sm font-medium text-gray-900">{user?.name}</p>
                <p className="text-xs text-gray-500 capitalize">{user?.role}</p>
                {user?.reputationScore !== undefined && (
                  <p className="text-xs text-gray-500">
                    Reputation: {user.reputationScore}
                  </p>
                )}
              </div>
            </div>
          </div>
        </nav>
      </div>
    </div>
  );
};

export default MobileMenu;