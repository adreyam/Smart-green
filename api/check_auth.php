<?php
session_start();
header("Content-Type: application/json; charset=utf-8");

if (isset($_SESSION['eco2_authenticated']) && $_SESSION['eco2_authenticated'] === true) {
    echo json_encode([
        "authenticated" => true,
        "user" => [
            "id" => $_SESSION['eco2_user_id'],
            "role" => $_SESSION['eco2_user_role'],
            "name" => $_SESSION['eco2_user_name']
        ]
    ]);
} else {
    http_response_code(401);
    echo json_encode(["authenticated" => false, "error" => "Not authenticated"]);
}
