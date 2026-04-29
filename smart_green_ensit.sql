-- ============================================================
--  smart_green_ensit.sql
--  ECO² ENSIT – Database schema
--  Import via phpMyAdmin or run in MySQL CLI
-- ============================================================

CREATE DATABASE IF NOT EXISTS `smart_green_ensit`
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE `smart_green_ensit`;

-- ── Users table ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `users` (
    `id`            INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    `first_name`    VARCHAR(100)    NOT NULL,
    `last_name`     VARCHAR(100)    NOT NULL,
    `email`         VARCHAR(255)    NOT NULL,
    `password_hash` VARCHAR(255)    NOT NULL,
    `department`    VARCHAR(150)    NOT NULL DEFAULT '',
    `role`          ENUM('admin','enseignant','personnel') NOT NULL DEFAULT 'personnel',
    `status`        ENUM('pending','active','disabled')   NOT NULL DEFAULT 'pending',
    `created_at`    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`    DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Sessions table ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `sessions` (
    `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id`    INT UNSIGNED NOT NULL,
    `token`      VARCHAR(128) NOT NULL,
    `expires_at` DATETIME     NOT NULL,
    `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_user_id` (`user_id`),          -- one active session per user
    UNIQUE KEY `uq_token`   (`token`),
    CONSTRAINT `fk_sessions_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ── Default admin account ─────────────────────────────────────
-- Email:    admin@ensit.tn
-- Password: Admin@2026   ← change this after first login!
INSERT IGNORE INTO `users`
    (`first_name`, `last_name`, `email`, `password_hash`, `department`, `role`, `status`)
VALUES (
    'Admin',
    'ECO2',
    'admin@ensit.tn',
    '$2y$10$9SbtV8U1doaGQTGBq0aBoO0wYsMkqb5ZplCMSzIGHtnti/UveieWq',
    'Administration Centrale',
    'admin',
    'active'
);
