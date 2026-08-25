package com.hoppay.bankservice.repository;

import com.hoppay.bankservice.entity.Account;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface AccountRepository extends JpaRepository<Account, Long> {
    Optional<Account> findByAccountNumber(String accountNumber);
    Optional<Account> findByUpiId(String upiId);
    boolean existsByAccountNumber(String accountNumber);
    boolean existsByUpiId(String upiId);
}
