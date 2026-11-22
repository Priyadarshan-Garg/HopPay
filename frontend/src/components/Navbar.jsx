import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
    const [isOpen, setIsOpen] = useState(false);
    const { user, logout } = useAuth();
    const location = useLocation();

    const handleLogout = () => {
        logout();
        setIsOpen(false);
    };

    const isActive = (path) =>
        path === '/dashboard'
            ? location.pathname === '/dashboard' || location.pathname === '/'
            : location.pathname === path;

    return (
        <nav className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 sticky top-0 z-50">
            <div className="max-w-5xl mx-auto px-4 sm:px-6">
                <div className="flex items-center justify-between h-16">
                    {/* Brand Logo */}
                    <Link to="/" className="flex items-center gap-2.5 group">
            <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#5F259F] to-[#431875] flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </span>
                        <div className="flex flex-col leading-none">
              <span className="font-display font-extrabold text-lg tracking-tight text-slate-900">
                Hop<span className="text-[#5F259F]">Pay</span>
              </span>
                            <span className="text-[10px] font-semibold tracking-wider uppercase text-slate-400">
                Offline UPI Mesh
              </span>
                        </div>
                    </Link>

                    {/* Desktop Navigation */}
                    <div className="hidden md:flex items-center gap-2">
                        {user ? (
                            <>
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-50 border border-purple-100 mr-2">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                    <span className="text-xs font-mono font-semibold text-[#5F259F]">
                    {user.upiId || user.email}
                  </span>
                                </div>
                                <Link
                                    to="/dashboard"
                                    className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${
                                        isActive('/dashboard')
                                            ? 'bg-[#5F259F] text-white shadow-xs'
                                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                                    }`}
                                >
                                    Dashboard
                                </Link>
                                <button
                                    onClick={handleLogout}
                                    className="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors"
                                >
                                    Logout
                                </button>
                            </>
                        ) : (
                            <>
                                <Link
                                    to="/login"
                                    className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                                        isActive('/login')
                                            ? 'bg-[#5F259F] text-white'
                                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                                    }`}
                                >
                                    Sign In
                                </Link>
                                <Link
                                    to="/register"
                                    className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                                        isActive('/register')
                                            ? 'bg-[#5F259F] text-white'
                                            : 'bg-purple-50 text-[#5F259F] hover:bg-purple-100'
                                    }`}
                                >
                                    Create Account
                                </Link>
                            </>
                        )}
                    </div>

                    {/* Mobile Menu Button */}
                    <div className="md:hidden">
                        <button
                            onClick={() => setIsOpen(!isOpen)}
                            type="button"
                            className="inline-flex items-center justify-center p-2 rounded-xl text-slate-600 hover:bg-slate-100 focus:outline-none"
                        >
                            <span className="sr-only">Toggle navigation</span>
                            {!isOpen ? (
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth="1.8" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                                </svg>
                            ) : (
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth="1.8" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Mobile Dropdown */}
            {isOpen && (
                <div className="md:hidden bg-white border-t border-slate-100 px-4 py-3 space-y-1.5 shadow-lg">
                    {user ? (
                        <>
                            <div className="px-3 py-2 rounded-xl bg-purple-50 text-xs font-mono font-semibold text-[#5F259F] mb-2">
                                {user.upiId || user.email}
                            </div>
                            <Link
                                to="/dashboard"
                                onClick={() => setIsOpen(false)}
                                className={`block px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                                    isActive('/dashboard') ? 'bg-[#5F259F] text-white' : 'text-slate-700 hover:bg-slate-100'
                                }`}
                            >
                                Dashboard
                            </Link>
                            <button
                                onClick={handleLogout}
                                className="w-full text-left block px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50"
                            >
                                Logout
                            </button>
                        </>
                    ) : (
                        <>
                            <Link
                                to="/login"
                                onClick={() => setIsOpen(false)}
                                className={`block px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                                    isActive('/login') ? 'bg-[#5F259F] text-white' : 'text-slate-700 hover:bg-slate-100'
                                }`}
                            >
                                Sign In
                            </Link>
                            <Link
                                to="/register"
                                onClick={() => setIsOpen(false)}
                                className={`block px-3.5 py-2.5 rounded-xl text-sm font-semibold ${
                                    isActive('/register') ? 'bg-[#5F259F] text-white' : 'text-slate-700 hover:bg-slate-100'
                                }`}
                            >
                                Create Account
                            </Link>
                        </>
                    )}
                </div>
            )}
        </nav>
    );
}