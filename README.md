# HopPay

HopPay is a microservices-based simulator for offline peer-to-peer payments. Instead of requiring a live internet connection at the moment of transfer, payment payloads are encrypted into packets, routed hop-by-hop through local relay nodes, and settled at the bank once the packet reaches an internet-connected gateway.

## Architecture

The system is split into 6 Spring Boot microservices (Java 21), a shared `common-library`, and a React frontend:

| Service | Port | Responsibility |
|---|---|---|
| `user-service` | 8081 | User registration, JWT authentication, and UPI ID assignment (`name@hoppay`) |
| `relay-service-1` | 8082 | First hop node; checks TTL/hop limits and forwards encrypted packets |
| `relay-service-2` | 8083 | Second hop node; appends route trace and forwards to the gateway |
| `gateway-service` | 8084 | Edge node that bridges offline relays to the online bank service |
| `bank-service` | 8085 | Decrypts payloads using its RSA private key, updates balances, and records ledger entries |
| `transaction-service` | 8086 | Initiates transactions, applies hybrid encryption, and pushes live STOMP WebSocket updates |
| `frontend` | 3000 | React + Vite client with dashboard, payment simulator, and live hop tracker |

## Packet Flow

```text
Frontend -> Transaction Service (Encrypt) -> Relay 1 -> Relay 2 -> Gateway -> Bank Service (Decrypt & Settle)
```

## Security & Reliability

- **Hybrid Encryption:** Payloads are encrypted using AES-GCM, and the symmetric key is encrypted with the bank's RSA public key (`common-library`). Relay and gateway nodes forward packets without being able to read or alter payment details.
- **Integrity Check:** Every packet includes a SHA-256 hash generated at creation to detect tampering along the route.
- **Idempotency:** `bank-service` tracks processed transaction UUIDs so retried or duplicate packets cannot cause double-spending.
- **Live Status Tracking:** `transaction-service` broadcasts hop events over STOMP/SockJS so the frontend updates each stage in real time.

## Screenshots & Demo

### Dashboard & Payment Simulator
![Dashboard](docs/screenshots/demo.gif)

### Live Packet Hop Tracker
[![Watch HopPay Demo](docs/screenshots/HopPay-Image.png)](https://drive.google.com/drive/folders/1auwJjfB-7StZ7IaCeuyB2qo5hsX1xOGj?usp=sharing)

**[▶ Watch HopPay Live Demo Video](https://drive.google.com/drive/folders/1auwJjfB-7StZ7IaCeuyB2qo5hsX1xOGj?usp=sharing)**

## Running Locally

### Prerequisites
- Java 21 & Maven
- Docker & Docker Compose
- Node.js 20+ (only if running `frontend` outside Docker)

### Setup

1. Build all backend JARs from the project root:
   ```bash
   mvn clean package -DskipTests
   ```

2. Start MySQL, all 6 microservices, and the React frontend:
   ```bash
   docker compose up --build -d
   ```

3. Open `http://localhost:3000` in your browser:
    - Register two accounts (you can pass an initial balance during signup).
    - Log in and send a payment from the dashboard using the receiver's `@hoppay` UPI ID.
    - Track the packet moving across relays and settling at the bank in the live tracker.

4. Stop all containers and wipe database volumes:
   ```bash
   docker compose down -v
   ```