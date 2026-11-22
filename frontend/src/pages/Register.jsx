import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Register() {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [initialBalance, setInitialBalance] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [loading, setLoading] = useState(false);
    const { register } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');

        if (!name || !email || !password || !confirmPassword) {
            setError('Please fill in all fields.');
            return;
        }

        if (password.length < 8) {
            setError('Password must be at least 8 characters long.');
            return;
        }

        const passwordPattern = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
        if (!passwordPattern.test(password)) {
            setError('Password must contain at least one letter and one number.');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match.');
            return;
        }

        if (
            initialBalance !== '' &&
            (isNaN(parseFloat(initialBalance)) || parseFloat(initialBalance) < 0)
        ) {
            setError('Initial balance must be zero or greater.');
            return;
        }

        setLoading(true);

        try {
            const result = await register(name, email, password, initialBalance);
            const upiMsg = result?.upiId ? ` Your UPI ID: ${result.upiId}` : '';
            setSuccess(`Account created!${upiMsg} Redirecting to sign in...`);
            setTimeout(() => {
                navigate('/login');
            }, 2000);
        } catch (err) {
            console.error(err);
            if (err.response && err.response.data) {
                const data = err.response.data;
                if (data.errors) {
                    setError(Object.values(data.errors).join(' '));
                } else if (data.message) {
                    setError(data.message);
                } else {
                    setError('Registration failed. Please check your inputs.');
                }
            } else {
                setError('Registration failed. Could not reach auth server.');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-[calc(100vh-4rem)] bg-[#F6F7FB] flex items-center justify-center px-4 py-10">
            <div className="max-w-md w-full bg-white border border-slate-200/80 rounded-3xl p-7 sm:p-8 shadow-sm">
                <div className="text-center mb-6">
          <span className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#5F259F] to-[#431875] flex items-center justify-center text-white mx-auto shadow-sm mb-4">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </span>
                    <h2 className="font-display text-2xl font-extrabold text-slate-900">Create Account</h2>
                    <p className="text-xs text-slate-500 mt-1">
                        Get your instant @HopPay UPI ID and wallet
                    </p>
                </div>

                {error && (
                    <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-4 py-3 rounded-xl mb-4">
                        {error}
                    </div>
                )}

                {success && (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium px-4 py-3 rounded-xl mb-4">
                        {success}
                    </div>
                )}

                <form className="space-y-3.5" onSubmit={handleSubmit}>
                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Full Name
                        </label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5F259F]/15 focus:border-[#5F259F] transition-all placeholder:text-slate-400"
                            placeholder="Priyadarshan Garg"
                            required
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Email Address
                        </label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5F259F]/15 focus:border-[#5F259F] transition-all placeholder:text-slate-400"
                            placeholder="name@example.com"
                            required
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Password
                            </label>
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5F259F]/15 focus:border-[#5F259F] transition-all placeholder:text-slate-400"
                                placeholder="Min 8 chars"
                                required
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Confirm Password
                            </label>
                            <input
                                type="password"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5F259F]/15 focus:border-[#5F259F] transition-all placeholder:text-slate-400"
                                placeholder="Re-enter"
                                required
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Opening Balance (₹) <span className="text-slate-400 font-normal">(optional)</span>
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={initialBalance}
                            onChange={(e) => setInitialBalance(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-medium tabular-nums text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5F259F]/15 focus:border-[#5F259F] transition-all placeholder:text-slate-400"
                            placeholder="10000.00"
                        />
                        <div className="flex gap-2 mt-2">
                            {[1000, 5000, 10000].map((val) => (
                                <button
                                    key={val}
                                    type="button"
                                    onClick={() => setInitialBalance(String(val))}
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-600 hover:bg-purple-50 hover:text-[#5F259F] transition-colors"
                                >
                                    ₹{val.toLocaleString('en-IN')}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3.5 px-4 rounded-xl bg-[#5F259F] hover:bg-[#4D1D82] text-white text-sm font-bold transition-colors disabled:opacity-50 shadow-xs mt-2"
                    >
                        {loading ? 'Creating account...' : 'Create HopPay Account'}
                    </button>
                </form>

                <p className="text-center text-xs text-slate-500 mt-6">
                    Already have an account?{' '}
                    <Link to="/login" className="text-[#5F259F] font-bold hover:underline">
                        Sign in
                    </Link>
                </p>
            </div>
        </div>
    );
}