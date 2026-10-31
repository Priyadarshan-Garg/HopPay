# HopPay

HopPay is a microservices-based simulator for offline peer-to-peer payments. Transactions are encrypted into packets, routed hop-by-hop across local relay nodes, and settled at the bank once they reach an online gateway.

## Architecture

- `user-service` (8081) — Registration, JWT auth, `@hoppay` UPI ID generation
- `relay-service-1` & `relay-service-2` (8082, 8083) — Local hop nodes with TTL validation
- `gateway-service` (8084) — Bridges offline relay hops to online bank settlement
- `bank-service` (8085) — RSA decryption, balance updates, and ledger entries
- `transaction-service` (8086) — Hybrid encryption (AES-GCM + RSA) and STOMP WebSocket updates
- `frontend` (3000) — React + Vite client with payment simulator and live hop tracker

## Screenshots

### Dashboard & Payment Simulator
![Dashboard](docs/screenshots/dashboard.webp)

### Live Packet Hop Tracker
![Live Tracker](docs/screenshots/live-tracker.webp)

*(Docker setup and local run instructions coming next.)*
