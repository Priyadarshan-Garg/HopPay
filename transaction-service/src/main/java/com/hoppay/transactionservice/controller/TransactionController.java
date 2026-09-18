package com.hoppay.transactionservice.controller;

import com.hoppay.common.dto.Packet;
import com.hoppay.common.dto.TransactionEvent;
import com.hoppay.common.dto.UserDto;
import com.hoppay.transactionservice.dto.CreateTransactionRequest;
import com.hoppay.transactionservice.dto.TransactionResponse;
import com.hoppay.transactionservice.service.TransactionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/transactions")
@RequiredArgsConstructor
public class TransactionController {

    private final TransactionService transactionService;

    @PostMapping
    public ResponseEntity<TransactionResponse> createTransaction(
            @Valid @RequestBody CreateTransactionRequest request,
            @AuthenticationPrincipal UserDto sender
    ) {
        TransactionResponse response = transactionService.createTransaction(request, sender);
        return new ResponseEntity<>(response, HttpStatus.CREATED);
    }

    @GetMapping
    public ResponseEntity<List<TransactionResponse>> getMyTransactions(
            @AuthenticationPrincipal UserDto sender
    ) {
        String upiId = sender.getUpiId();
        if (upiId != null && !upiId.isBlank()) {
            List<TransactionResponse> responses = transactionService.getUserTransactions(upiId);
            return ResponseEntity.ok(responses);
        }
        // Fallback to sender-only transactions by email
        List<TransactionResponse> responses = transactionService.getSenderTransactions(sender.getEmail());
        return ResponseEntity.ok(responses);
    }

    @GetMapping("/{transactionId}")
    public ResponseEntity<TransactionResponse> getTransactionDetails(
            @PathVariable UUID transactionId
    ) {
        TransactionResponse response = transactionService.getTransactionByUuid(transactionId);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/{transactionId}/events")
    public ResponseEntity<List<TransactionEvent>> getTransactionEvents(
            @PathVariable UUID transactionId
    ) {
        List<TransactionEvent> events = transactionService.getTransactionEvents(transactionId);
        return ResponseEntity.ok(events);
    }

    @PostMapping("/packet-status")
    public ResponseEntity<Void> updatePacketStatus(@RequestBody Packet packet) {
        transactionService.updatePacketStatus(packet);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/events")
    public ResponseEntity<Void> receiveTransactionEvent(@RequestBody TransactionEvent event) {
        transactionService.processTransactionEvent(event);
        return ResponseEntity.ok().build();
    }
}
