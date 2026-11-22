import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import TransactionTracker from '../components/TransactionTracker';
import { BANK_SERVICE_URL, TRANSACTION_SERVICE_URL } from '../utils/urlHelper';

const QUICK_AMOUNTS = [100, 500, 1000, 2000];

export default function Dashboard() {
    const { user } = useAuth();

    const [balance, setBalance] = useState(0.0);
    const [hideBalance, setHideBalance] = useState(false);
    const [copied, setCopied] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);

    const [payee, setPayee] = useState('');
    const [amount, setAmount] = useState('');
    const [activeTxnId, setActiveTxnId] = useState(null);
    const [paymentError, setPaymentError] = useState('');
    const [isSimulating, setIsSimulating] = useState(false);

    const [transactions, setTransactions] = useState([]);
    const [filter, setFilter] = useState('ALL');

    const senderUpiId = user?.upiId || '';
    const bankServiceUrl = BANK_SERVICE_URL;
    const transactionServiceUrl = TRANSACTION_SERVICE_URL;

    const fetchRealBalance = useCallback(async () => {
        if (!senderUpiId) return;
        try {
            const res = await axios.get(`${bankServiceUrl}/api/accounts/upi/${senderUpiId}`);
            if (res.data && res.data.currentBalance !== undefined) {
                setBalance(res.data.currentBalance);
            }
        } catch (err) {
            console.error('Failed to fetch account balance from Bank-Service:', err);
        }
    }, [bankServiceUrl, senderUpiId]);

    const fetchRealTransactions = useCallback(async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`${transactionServiceUrl}/api/transactions`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data) {
                const mapped = res.data.map((txn) => {
                    const isSender =
                        txn.senderUpiId?.toLowerCase() === senderUpiId.toLowerCase();
                    return {
                        id: txn.transactionId,
                        type: isSender ? 'SENT' : 'RECEIVED',
                        counterparty: isSender ? txn.receiverUpiId : txn.senderUpiId,
                        amount: txn.amount,
                        status: txn.status
                    };
                });
                setTransactions(mapped);
            }
        } catch (err) {
            console.error('Failed to fetch transactions from Transaction-Service:', err);
        }
    }, [transactionServiceUrl, senderUpiId]);

    const loadData = useCallback(async () => {
        setIsRefreshing(true);
        await Promise.all([fetchRealBalance(), fetchRealTransactions()]);
        setTimeout(() => setIsRefreshing(false), 350);
    }, [fetchRealBalance, fetchRealTransactions]);

    useEffect(() => {
        loadData();
        const interval = setInterval(() => {
            fetchRealBalance();
            fetchRealTransactions();
        }, 5000);
        return () => clearInterval(interval);
    }, [loadData, fetchRealBalance, fetchRealTransactions]);

    const handleCopyUpi = () => {
        if (!senderUpiId) return;
        navigator.clipboard?.writeText(senderUpiId);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    };

    const handleSimulatePayment = async (e) => {
        e.preventDefault();
        setPaymentError('');

        if (!payee || !amount || parseFloat(amount) <= 0) return;

        if (payee.trim().toLowerCase() === senderUpiId.toLowerCase()) {
            setPaymentError('You cannot send money to your own UPI ID.');
            return;
        }

        setIsSimulating(true);

        try {
            const token = localStorage.getItem('token');
            const response = await axios.post(
                `${transactionServiceUrl}/api/transactions`,
                {
                    receiverUpiId: payee.trim(),
                    amount: parseFloat(amount)
                },
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );

            const { transactionId } = response.data;
            setActiveTxnId(transactionId);
            setIsSimulating(false);

            fetchRealBalance();
            fetchRealTransactions();

            setPayee('');
            setAmount('');
        } catch (err) {
            console.error('Failed to create transaction:', err);
            if (err.response && err.response.data) {
                setPaymentError(err.response.data.message || 'Transaction failed. Please try again.');
            } else {
                setPaymentError('Transaction failed. Could not reach the server.');
            }
            setIsSimulating(false);
        }
    };

    const filteredTransactions = transactions.filter((txn) => {
        if (filter === 'ALL') return true;
        return txn.type === filter;
    });

    return (
        <div className="min-h-[calc(100vh-4rem)] bg-[#F6F7FB] py-6 sm:py-8 px-4 sm:px-6">
            <div className="max-w-5xl mx-auto space-y-6">
                {/* Top Greeting Strip */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h1 className="font-display text-2xl font-extrabold text-slate-900 tracking-tight">
                            Hi, {user?.fullName?.split(' ')[0] || 'User'}
                        </h1>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Encrypted multi-hop offline UPI wallet • Auto-sync active
                        </p>
                    </div>
                    <button
                        onClick={loadData}
                        className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:border-[#5F259F] hover:text-[#5F259F] transition-colors shadow-2xs"
                    >
                        <svg
                            className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#5F259F]' : ''}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="2.3"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99"
                            />
                        </svg>
                        Sync Wallet
                    </button>
                </div>

                {/* Live WebSocket Tracker */}
                {activeTxnId && (
                    <TransactionTracker
                        transactionId={activeTxnId}
                        onClose={() => {
                            setActiveTxnId(null);
                            loadData();
                        }}
                    />
                )}

                {/* Main 2-Column Wallet + Send Payment Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left: PhonePe-Inspired Wallet Hero Card */}
                    <div className="lg:col-span-5 flex flex-col gap-4">
                        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#5F259F] via-[#511D8C] to-[#361163] p-6 text-white shadow-lg flex flex-col justify-between min-h-[240px]">
                            {/* Subtle ambient glow circles */}
                            <div className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-white/10 blur-2xl" />
                            <div className="pointer-events-none absolute -bottom-16 -left-10 w-44 h-44 rounded-full bg-purple-400/20 blur-2xl" />

                            {/* Card Top Row */}
                            <div className="relative flex items-center justify-between">
                                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-purple-200">
                    HopPay Wallet
                  </span>
                                    <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-semibold text-white">
                    UPI Lite
                  </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setHideBalance(!hideBalance)}
                                    title={hideBalance ? 'Show balance' : 'Hide balance'}
                                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
                                >
                                    {hideBalance ? (
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                                        </svg>
                                    ) : (
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                        </svg>
                                    )}
                                </button>
                            </div>

                            {/* Balance Display */}
                            <div className="relative my-5">
                                <p className="text-xs text-purple-200/90 font-medium">Available Balance</p>
                                <div className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums mt-1">
                                    {hideBalance
                                        ? '₹ ••••••'
                                        : `₹${Number(balance).toLocaleString('en-IN', {
                                            minimumFractionDigits: 2,
                                            maximumFractionDigits: 2
                                        })}`}
                                </div>
                            </div>

                            {/* UPI ID Copy Pill */}
                            <div className="relative flex items-center justify-between gap-2 bg-black/20 backdrop-blur-xs border border-white/10 rounded-xl px-3.5 py-2.5">
                                <div className="min-w-0">
                                    <p className="text-[10px] uppercase tracking-wider text-purple-200/80 font-semibold">
                                        My UPI ID
                                    </p>
                                    <p className="text-xs font-mono font-semibold text-white truncate">
                                        {senderUpiId || 'Not assigned'}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleCopyUpi}
                                    className="shrink-0 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-white transition-colors"
                                >
                                    {copied ? 'Copied!' : 'Copy'}
                                </button>
                            </div>
                        </div>

                        {/* Compact Security Info Strip */}
                        <div className="bg-white border border-slate-200/80 rounded-2xl px-4 py-3.5 flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                                </svg>
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800">AES-256 + RSA Hybrid Protected</p>
                                <p className="text-[11px] text-slate-500 truncate">
                                    Relays forward sealed packets without reading amount or payee
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Right: Minimalist Send Money Card */}
                    <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between mb-5">
                                <div>
                                    <h2 className="font-display text-lg font-bold text-slate-900">
                                        Send Money
                                    </h2>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        Transfer instantly via offline relay hops
                                    </p>
                                </div>
                                <span className="h-9 w-9 rounded-xl bg-purple-50 text-[#5F259F] flex items-center justify-center">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                  </svg>
                </span>
                            </div>

                            {paymentError && (
                                <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-4 py-3 rounded-xl mb-5">
                                    <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                                    </svg>
                                    <span>{paymentError}</span>
                                </div>
                            )}

                            <form onSubmit={handleSimulatePayment} className="space-y-4">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                        Payee UPI ID
                                    </label>
                                    <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">
                      @
                    </span>
                                        <input
                                            type="text"
                                            required
                                            value={payee}
                                            onChange={(e) => {
                                                setPayee(e.target.value);
                                                setPaymentError('');
                                            }}
                                            placeholder="friend@HopPay"
                                            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-3 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:border-[#5F259F] focus:ring-2 focus:ring-[#5F259F]/15 transition-all placeholder:text-slate-400"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                                        Amount
                                    </label>
                                    <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-700 font-display font-bold text-base">
                      ₹
                    </span>
                                        <input
                                            type="number"
                                            required
                                            min="0.01"
                                            step="0.01"
                                            value={amount}
                                            onChange={(e) => {
                                                setAmount(e.target.value);
                                                setPaymentError('');
                                            }}
                                            placeholder="0.00"
                                            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-3 text-base font-display font-bold tabular-nums text-slate-900 focus:bg-white focus:outline-none focus:border-[#5F259F] focus:ring-2 focus:ring-[#5F259F]/15 transition-all placeholder:text-slate-400"
                                        />
                                    </div>

                                    {/* Quick Amount Chips */}
                                    <div className="flex flex-wrap gap-2 mt-2.5">
                                        {QUICK_AMOUNTS.map((val) => (
                                            <button
                                                key={val}
                                                type="button"
                                                onClick={() => {
                                                    setAmount(String(val));
                                                    setPaymentError('');
                                                }}
                                                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                                                    Number(amount) === val
                                                        ? 'bg-[#5F259F] text-white border-[#5F259F]'
                                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-[#5F259F] hover:text-[#5F259F]'
                                                }`}
                                            >
                                                +₹{val.toLocaleString('en-IN')}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={isSimulating}
                                    className="w-full mt-2 py-3.5 px-4 rounded-xl bg-[#5F259F] hover:bg-[#4D1D82] active:scale-[0.99] text-white text-sm font-bold transition-all disabled:opacity-50 shadow-sm flex items-center justify-center gap-2"
                                >
                                    {isSimulating ? (
                                        <>
                                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            Encrypting & Relaying...
                                        </>
                                    ) : (
                                        <>
                                            Pay Securely
                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                                            </svg>
                                        </>
                                    )}
                                </button>
                            </form>
                        </div>
                    </div>
                </div>

                {/* Passbook-Style Transaction History */}
                <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                        <div>
                            <h3 className="font-display text-lg font-bold text-slate-900">
                                Recent Transactions
                            </h3>
                            <p className="text-xs text-slate-500">
                                {transactions.length} total {transactions.length === 1 ? 'record' : 'records'}
                            </p>
                        </div>

                        {/* Filter Pills */}
                        <div className="inline-flex bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
                            {['ALL', 'SENT', 'RECEIVED'].map((tab) => (
                                <button
                                    key={tab}
                                    type="button"
                                    onClick={() => setFilter(tab)}
                                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                                        filter === tab
                                            ? 'bg-white text-[#5F259F] shadow-2xs'
                                            : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                >
                                    {tab === 'ALL' ? 'All' : tab === 'SENT' ? 'Paid' : 'Received'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {filteredTransactions.length === 0 ? (
                        <div className="py-12 text-center">
                            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                                </svg>
                            </div>
                            <p className="text-sm font-semibold text-slate-700">No transactions yet</p>
                            <p className="text-xs text-slate-400 mt-1">
                                Send an offline payment above to see live hop settlement here.
                            </p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100 mt-1">
                            {filteredTransactions.map((txn) => {
                                const isSent = txn.type === 'SENT';
                                return (
                                    <div
                                        key={txn.id}
                                        className="py-3.5 px-2 -mx-2 rounded-2xl hover:bg-slate-50/90 transition-colors flex items-center justify-between gap-3"
                                    >
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            {/* Directional Icon */}
                                            <div
                                                className={`h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 ${
                                                    isSent
                                                        ? 'bg-purple-50 text-[#5F259F]'
                                                        : 'bg-emerald-50 text-emerald-600'
                                                }`}
                                            >
                                                {isSent ? (
                                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 19.5l15-15m0 0H8.25m11.25 0v11.25" />
                                                    </svg>
                                                ) : (
                                                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 4.5l-15 15m0 0h11.25m-11.25 0V8.25" />
                                                    </svg>
                                                )}
                                            </div>

                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-slate-900 truncate">
                                                    {isSent ? 'Paid to ' : 'Received from '}
                                                    <span className="font-mono text-[13px]">{txn.counterparty}</span>
                                                </p>
                                                <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] font-mono text-slate-400">
                            #{txn.id?.substring(0, 10)}
                          </span>
                                                    <span
                                                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                                            txn.status === 'SUCCESS'
                                                                ? 'bg-emerald-50 text-emerald-700'
                                                                : txn.status === 'FAILED'
                                                                    ? 'bg-red-50 text-red-700'
                                                                    : 'bg-amber-50 text-amber-700'
                                                        }`}
                                                    >
                            {txn.status}
                          </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="text-right shrink-0">
                                            <p
                                                className={`font-display text-sm sm:text-base font-bold tabular-nums ${
                                                    isSent ? 'text-slate-900' : 'text-emerald-600'
                                                }`}
                                            >
                                                {isSent ? '-' : '+'}₹
                                                {Number(txn.amount).toLocaleString('en-IN', {
                                                    minimumFractionDigits: 2,
                                                    maximumFractionDigits: 2
                                                })}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}