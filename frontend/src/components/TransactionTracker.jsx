import React, { useState, useEffect, useMemo } from 'react';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import axios from 'axios';
import { TRANSACTION_SERVICE_URL } from '../utils/urlHelper';

export default function TransactionTracker({ transactionId, onClose }) {
    const [connectionStatus, setConnectionStatus] = useState('CONNECTING');
    const [events, setEvents] = useState([]);

    const steps = [
        { key: 'CREATED', label: 'Created' },
        { key: 'ENCRYPTED', label: 'Encrypted' },
        { key: 'RELAY_1', label: 'Relay 1' },
        { key: 'RELAY_2', label: 'Relay 2' },
        { key: 'GATEWAY', label: 'Gateway' },
        { key: 'BANK', label: 'Bank' },
        { key: 'COMPLETED', label: 'Settled' }
    ];

    const derivedStatus = useMemo(() => {
        if (events.length === 0) return null;

        const stagePriority = {
            CREATED: 0,
            ENCRYPTED: 1,
            RELAY_1: 2,
            RELAY_2: 3,
            GATEWAY: 4,
            BANK: 5,
            COMPLETED: 6
        };

        const terminalEvent = events.find(
            (e) =>
                e.transactionStatus === 'SUCCESS' ||
                e.transactionStatus === 'FAILED' ||
                e.transactionStatus === 'EXPIRED' ||
                e.currentStage === 'COMPLETED'
        );
        if (terminalEvent) return terminalEvent;

        let best = events[0];
        for (const evt of events) {
            const evtPriority = stagePriority[evt.currentStage] ?? -1;
            const bestPriority = stagePriority[best.currentStage] ?? -1;
            if (evtPriority > bestPriority) {
                best = evt;
            }
        }
        return best;
    }, [events]);

    const fullRouteHistory = useMemo(() => {
        if (events.length === 0) return ['Transaction-Service'];

        const stageOrder = ['CREATED', 'ENCRYPTED', 'RELAY_1', 'RELAY_2', 'GATEWAY', 'BANK', 'COMPLETED'];
        const stageToNode = {
            CREATED: 'Transaction-Service',
            ENCRYPTED: 'Transaction-Service',
            RELAY_1: 'Relay-1',
            RELAY_2: 'Relay-2',
            GATEWAY: 'Gateway',
            BANK: 'Bank-Service',
            COMPLETED: 'Bank-Service'
        };

        const seenStages = new Set(events.map((e) => e.currentStage));
        const route = [];
        const addedNodes = new Set();

        for (const stage of stageOrder) {
            if (seenStages.has(stage)) {
                const node = stageToNode[stage];
                if (!addedNodes.has(node)) {
                    route.push(node);
                    addedNodes.add(node);
                }
            }
        }

        return route.length > 0 ? route : ['Transaction-Service'];
    }, [events]);

    useEffect(() => {
        if (!transactionId) return;

        setConnectionStatus('CONNECTING');
        setEvents([]);

        const mergeEvents = (existing, incoming) => {
            const merged = [...existing];
            for (const evt of incoming) {
                const isDupe = merged.some(
                    (e) => e.message === evt.message && e.currentStage === evt.currentStage
                );
                if (!isDupe) {
                    merged.push(evt);
                }
            }
            merged.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
            return merged;
        };

        const token = localStorage.getItem('token');
        let isTerminal = false;
        const transactionServiceUrl = TRANSACTION_SERVICE_URL;

        const fetchHistory = () => {
            axios
                .get(`${transactionServiceUrl}/api/transactions/${transactionId}/events`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
                .then((res) => {
                    if (res.data && res.data.length > 0) {
                        setEvents((prev) => mergeEvents(prev, res.data));
                        if (
                            res.data.some(
                                (e) =>
                                    e.currentStage === 'COMPLETED' ||
                                    e.transactionStatus === 'SUCCESS' ||
                                    e.transactionStatus === 'FAILED'
                            )
                        ) {
                            isTerminal = true;
                        }
                    }
                })
                .catch((err) => console.error('[Tracker] Failed to fetch history:', err));

            axios
                .get(`${transactionServiceUrl}/api/transactions/${transactionId}`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
                .then((res) => {
                    if (res.data && res.data.status === 'SUCCESS') {
                        setEvents((prev) => {
                            const hasCompleted = prev.some((e) => e.currentStage === 'COMPLETED');
                            if (!hasCompleted) {
                                return mergeEvents(prev, [
                                    {
                                        transactionId,
                                        currentStage: 'COMPLETED',
                                        transactionStatus: 'SUCCESS',
                                        message: 'Transaction Completed Successfully',
                                        timestamp: new Date().toISOString()
                                    }
                                ]);
                            }
                            return prev;
                        });
                        isTerminal = true;
                    }
                })
                .catch(() => {});
        };

        fetchHistory();

        let pollCount = 0;
        const pollInterval = setInterval(() => {
            pollCount++;
            if (isTerminal || pollCount > 40) {
                clearInterval(pollInterval);
                return;
            }
            fetchHistory();
        }, 1500);

        const stompClient = new Client({
            webSocketFactory: () => new SockJS(`${transactionServiceUrl}/ws`),
            reconnectDelay: 5000,
            heartbeatIncoming: 4000,
            heartbeatOutgoing: 4000
        });

        stompClient.onConnect = () => {
            setConnectionStatus('CONNECTED');
            stompClient.subscribe(`/topic/transactions/${transactionId}`, (message) => {
                const event = JSON.parse(message.body);
                setEvents((prev) => {
                    const isDupe = prev.some(
                        (e) => e.message === event.message && e.currentStage === event.currentStage
                    );
                    if (isDupe) return prev;
                    const updated = [...prev, event];
                    updated.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
                    return updated;
                });
            });
        };

        stompClient.onWebSocketClose = () => setConnectionStatus('DISCONNECTED');
        stompClient.onStompError = () => setConnectionStatus('ERROR');

        stompClient.activate();

        return () => {
            clearInterval(pollInterval);
            stompClient.deactivate();
        };
    }, [transactionId]);

    const getStepState = (stepKey) => {
        const isFailed = events.some((e) => e.transactionStatus === 'FAILED');
        const isExpired = events.some((e) => e.transactionStatus === 'EXPIRED');
        const isSuccess = events.some(
            (e) => e.transactionStatus === 'SUCCESS' || e.currentStage === 'COMPLETED'
        );

        const stepEvent = [...events].reverse().find((e) => e.currentStage === stepKey);
        const hasEvent = !!stepEvent;

        if (isFailed || isExpired) {
            const failedEvent = events.find(
                (e) => e.transactionStatus === 'FAILED' || e.transactionStatus === 'EXPIRED'
            );
            if (failedEvent && failedEvent.currentStage === stepKey) {
                return { status: 'FAILED', event: failedEvent };
            }
            if (hasEvent && stepEvent.transactionStatus !== 'FAILED' && stepEvent.transactionStatus !== 'EXPIRED') {
                return { status: 'SUCCESS', event: stepEvent };
            }
        }

        if (hasEvent) {
            if (stepEvent.transactionStatus === 'FAILED' || stepEvent.transactionStatus === 'EXPIRED') {
                return { status: 'FAILED', event: stepEvent };
            }
            return { status: 'SUCCESS', event: stepEvent };
        }

        if (isSuccess) {
            return { status: 'SUCCESS', event: null };
        }

        if (derivedStatus && derivedStatus.currentStage === stepKey) {
            return { status: 'ACTIVE', event: derivedStatus };
        }

        return { status: 'PENDING', event: null };
    };

    const displayStatus = useMemo(() => {
        if (!derivedStatus) return 'ENCRYPTING';
        const status = derivedStatus.transactionStatus;
        if (status === 'SUCCESS') return 'SUCCESS';
        if (status === 'FAILED') return 'FAILED';
        if (status === 'EXPIRED') return 'EXPIRED';
        return status || 'ROUTING';
    }, [derivedStatus]);

    const statusPillStyle =
        displayStatus === 'SUCCESS'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : displayStatus === 'FAILED' || displayStatus === 'EXPIRED'
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-purple-50 text-[#5F259F] border-purple-200';

    return (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-5 border-b border-slate-100">
                <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                            Live Packet Tracker
                        </h2>
                        <span className="text-[11px] font-mono font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
              #{transactionId.substring(0, 8)}
            </span>
                        <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                                connectionStatus === 'CONNECTED'
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-700'
                            }`}
                        >
              <span
                  className={`w-1.5 h-1.5 rounded-full ${
                      connectionStatus === 'CONNECTED' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
              />
                            {connectionStatus === 'CONNECTED' ? 'Live Socket' : 'Syncing'}
            </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                        End-to-end AES-GCM + RSA encrypted hop telemetry
                    </p>
                </div>

                {onClose && (
                    <button
                        onClick={onClose}
                        className="px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                    >
                        Dismiss
                    </button>
                )}
            </div>

            {/* Horizontal Stepper */}
            <div className="py-6">
                <div className="relative grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-y-5 gap-x-2">
                    {/* Desktop Connector Line */}
                    <div className="hidden md:block absolute left-8 right-8 top-4 h-[2px] bg-slate-200 z-0" />

                    {steps.map((step, idx) => {
                        const { status } = getStepState(step.key);

                        let circleStyle = 'bg-white border-slate-200 text-slate-400';
                        let labelStyle = 'text-slate-400 font-medium';
                        let ringPulse = null;

                        if (status === 'SUCCESS') {
                            circleStyle =
                                step.key === 'COMPLETED'
                                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                    : 'bg-[#5F259F] border-[#5F259F] text-white shadow-xs';
                            labelStyle = 'text-slate-800 font-semibold';
                        } else if (status === 'ACTIVE') {
                            circleStyle = 'bg-[#5F259F] border-[#5F259F] text-white shadow-sm';
                            labelStyle = 'text-[#5F259F] font-bold';
                            ringPulse = <span className="absolute inset-0 rounded-full bg-[#5F259F]/30 animate-ping" />;
                        } else if (status === 'FAILED') {
                            circleStyle = 'bg-red-500 border-red-500 text-white shadow-xs';
                            labelStyle = 'text-red-600 font-semibold';
                        }

                        return (
                            <div key={step.key} className="flex flex-col items-center z-10 relative">
                                <div
                                    className={`relative w-8 h-8 rounded-full border-2 flex items-center justify-center text-xs font-bold transition-all duration-300 ${circleStyle}`}
                                >
                                    {ringPulse}
                                    {status === 'SUCCESS' ? (
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                                        </svg>
                                    ) : status === 'FAILED' ? (
                                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.8">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    ) : (
                                        <span>{idx + 1}</span>
                                    )}
                                </div>
                                <span className={`text-[11px] mt-2 text-center whitespace-nowrap ${labelStyle}`}>
                  {step.label}
                </span>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Telemetry Footer */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
                <div className="bg-slate-50/80 border border-slate-200/70 rounded-xl p-3.5 flex items-center justify-between md:flex-col md:items-start md:justify-center">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Status
          </span>
                    <span
                        className={`mt-0 md:mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold border ${statusPillStyle}`}
                    >
            {displayStatus}
          </span>
                </div>

                <div className="md:col-span-2 bg-slate-50/80 border border-slate-200/70 rounded-xl p-3.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
            Relay Route Trace
          </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono font-medium text-slate-700">
                        {fullRouteHistory.map((node, i) => (
                            <React.Fragment key={node}>
                <span className="bg-white border border-slate-200 px-2 py-0.5 rounded-md text-slate-800">
                  {node}
                </span>
                                {i < fullRouteHistory.length - 1 && (
                                    <span className="text-[#5F259F] font-bold">→</span>
                                )}
                            </React.Fragment>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}