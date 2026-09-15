package com.hoppay.transactionservice.entity;

public enum TransactionStatus {
    CREATED,
    ENCRYPTED,
    ROUTING,
    DELIVERED,
    SUCCESS,
    FAILED,
    EXPIRED
}
