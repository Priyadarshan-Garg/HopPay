package com.hoppay.gatewayservice.controller;

import com.hoppay.common.dto.Packet;
import com.hoppay.common.dto.PacketStatus;
import com.hoppay.common.dto.TransactionEvent;
import com.hoppay.common.util.UrlUtil;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.time.LocalDateTime;
import java.util.ArrayList;

@RestController
@RequestMapping("/api/gateway")
@Slf4j
public class GatewayController {

    private static final int MAX_ATTEMPTS = 3;

    private final RestTemplate restTemplate;

    @Value("${services.bank-service.url}")
    private String bankServiceUrl;

    @Value("${services.transaction-service.url}")
    private String transactionServiceUrl;

    // Spring DI automatically injects the configured RestTemplate bean
    public GatewayController(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    @PostMapping("/receive")
    public ResponseEntity<Packet> receivePacket(@RequestBody Packet packet) {
        log.info("[GATEWAY] Received packetId={} txnId={} hop={}/{}",
                packet != null ? packet.getPacketId() : "null",
                packet != null ? packet.getTransactionId() : "null",
                packet != null ? packet.getHopCount() : "null",
                packet != null ? packet.getMaxHopCount() : "null");

        // 1. Validate packet & checksum
        if (packet == null || packet.getChecksum() == null || packet.getChecksum().isEmpty()) {
            log.warn("[GATEWAY] Drop: Packet or checksum missing");
            if (packet != null) {
                packet.setPacketStatus(PacketStatus.FAILED);
                notifyTransactionService(packet);
                publishEvent(packet, "GATEWAY", "FAILED", "Gateway Drop: Packet details or checksum missing");
            }
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(packet);
        }

        // 2. Validate TTL
        if (packet.getTtl() != null && LocalDateTime.now().isAfter(packet.getTtl())) {
            log.warn("[GATEWAY] Drop: TTL expired for packetId={} (ttl={})", packet.getPacketId(), packet.getTtl());
            packet.setPacketStatus(PacketStatus.DROPPED);
            notifyTransactionService(packet);
            publishEvent(packet, "GATEWAY", "FAILED", "Gateway Drop: TTL expired");
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(packet);
        }

        // 3. Validate Hop Count limits
        if (packet.getHopCount() >= packet.getMaxHopCount()) {
            log.warn("[GATEWAY] Drop: Max hops exceeded for packetId={}", packet.getPacketId());
            packet.setPacketStatus(PacketStatus.DROPPED);
            notifyTransactionService(packet);
            publishEvent(packet, "GATEWAY", "FAILED", "Gateway Drop: Max hops exceeded");
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(packet);
        }

        // 4. Update Packet route history & state
        packet.setHopCount(packet.getHopCount() + 1);
        if (packet.getRouteHistory() == null) {
            packet.setRouteHistory(new ArrayList<>());
        }
        packet.getRouteHistory().add("Gateway");
        packet.setCurrentNode("Gateway");
        packet.setNextNode("Bank");
        packet.setPacketStatus(PacketStatus.RECEIVED);

        // 5. Notify Transaction Service
        notifyTransactionService(packet);
        publishEvent(packet, "GATEWAY", "ROUTING", "Gateway Received: Ingested packet from hop");

        // 6. Forward packet to Bank Service with smart retries (exponential backoff)
        String targetUrl = UrlUtil.normalizeUrl(bankServiceUrl) + "/api/payments/process";
        log.info("[GATEWAY] Forwarding packetId={} to Bank at {}", packet.getPacketId(), targetUrl);

        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                if (attempt > 1) {
                    publishEvent(packet, "GATEWAY", "ROUTING",
                            "Retry Started: Attempt " + attempt + " to forward packet to Bank");
                }

                long startTime = System.currentTimeMillis();
                // String.class avoids tight DTO coupling with bank-service response payload
                ResponseEntity<String> response = restTemplate.postForEntity(targetUrl, packet, String.class);
                long elapsed = System.currentTimeMillis() - startTime;

                if (response.getStatusCode().is2xxSuccessful()) {
                    log.info("[GATEWAY] Forwarded packetId={} to Bank in {}ms (HTTP {})",
                            packet.getPacketId(), elapsed, response.getStatusCode().value());
                    packet.setPacketStatus(PacketStatus.FORWARDED);
                    notifyTransactionService(packet);
                    publishEvent(packet, "GATEWAY", "ROUTING",
                            "Gateway Forwarded: Packet forwarded to Bank successfully");
                    return ResponseEntity.ok(packet);
                }

                throw new RuntimeException("Bank Service returned non-2xx status: " + response.getStatusCode());

            } catch (HttpClientErrorException clientEx) {
                // 4xx errors (Bad Request / Invalid Signature / Insufficient Balance) won't succeed on retry
                log.error("[GATEWAY] Non-retryable 4xx from Bank for packetId={}: {}",
                        packet.getPacketId(), clientEx.getMessage());
                packet.setPacketStatus(PacketStatus.FAILED);
                notifyTransactionService(packet);
                publishEvent(packet, "GATEWAY", "FAILED",
                        "Gateway Rejected by Bank: " + clientEx.getStatusCode());
                return ResponseEntity.status(clientEx.getStatusCode()).body(packet);

            } catch (Exception e) {
                log.warn("[GATEWAY] Attempt {}/{} failed for packetId={}: {}",
                        attempt, MAX_ATTEMPTS, packet.getPacketId(), e.getMessage());

                if (attempt == MAX_ATTEMPTS) {
                    log.error("[GATEWAY] Exhausted all {} retries for packetId={}", MAX_ATTEMPTS, packet.getPacketId());
                    packet.setPacketStatus(PacketStatus.FAILED);
                    notifyTransactionService(packet);
                    publishEvent(packet, "GATEWAY", "FAILED",
                            "Gateway Forwarding Failed: Failed to route packet to Bank after all retries");
                    return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(packet);
                }

                // Exponential backoff: 1s after attempt 1, 2s after attempt 2
                try {
                    Thread.sleep(1000L * attempt);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    packet.setPacketStatus(PacketStatus.FAILED);
                    return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(packet);
                }
            }
        }

        packet.setPacketStatus(PacketStatus.FAILED);
        notifyTransactionService(packet);
        publishEvent(packet, "GATEWAY", "FAILED", "Gateway Forwarding Failed: Routing failed");
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(packet);
    }

    private void notifyTransactionService(Packet packet) {
        String callbackUrl = UrlUtil.normalizeUrl(transactionServiceUrl) + "/api/transactions/packet-status";
        try {
            restTemplate.postForEntity(callbackUrl, packet, Void.class);
        } catch (Exception e) {
            log.warn("[GATEWAY] Failed to notify Transaction Service for packetId={}: {}",
                    packet.getPacketId(), e.getMessage());
        }
    }

    private void publishEvent(Packet packet, String stage, String txnStatus, String message) {
        String eventUrl = UrlUtil.normalizeUrl(transactionServiceUrl) + "/api/transactions/events";
        try {
            TransactionEvent event = TransactionEvent.builder()
                    .transactionId(packet.getTransactionId())
                    .timestamp(LocalDateTime.now())
                    .serviceName("Gateway")
                    .currentStage(stage)
                    .transactionStatus(txnStatus)
                    .packetStatus(packet.getPacketStatus() != null ? packet.getPacketStatus().name() : null)
                    .hopCount(packet.getHopCount())
                    .routeHistory(packet.getRouteHistory())
                    .message(message)
                    .build();
            restTemplate.postForEntity(eventUrl, event, Void.class);
        } catch (Exception e) {
            log.warn("[GATEWAY] Failed to publish event to Transaction Service: {}", e.getMessage());
        }
    }
}