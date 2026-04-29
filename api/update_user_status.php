<?php
header("Content-Type: application/json; charset=utf-8");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["error" => "Method not allowed"]);
    exit();
}

$host = "localhost";
$db = "smart_green_ensit";
$user = "root";
$pass = "";

try {
    $pdo = new PDO("mysql:host=$host;dbname=$db;charset=utf8mb4", $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
    ]);
    
    session_start();
    $admin_id = $_SESSION['eco2_user_id'] ?? null;
    $role = $_SESSION['eco2_user_role'] ?? null;

    if (!$admin_id || $role !== 'admin') {
        http_response_code(403);
        echo json_encode(["error" => "Forbidden. Admin access required."]);
        exit();
    }
    
    $body = json_decode(file_get_contents("php://input"), true);
    $target_user_id = $body['user_id'] ?? null;
    $new_status = $body['status'] ?? null;
    
    if (!$target_user_id || !$new_status) {
        http_response_code(422);
        echo json_encode(["error" => "Missing parameters"]);
        exit();
    }
    
    // Prevent admin from rejecting themselves
    if ($admin_id == $target_user_id && $new_status !== 'active') {
        http_response_code(400);
        echo json_encode(["error" => "You cannot reject or pend your own admin account."]);
        exit();
    }
    
    // Update status
    $stmt = $pdo->prepare("UPDATE users SET status = :status WHERE id = :id");
    $stmt->execute(['status' => $new_status, 'id' => $target_user_id]);
    
    echo json_encode(["success" => true, "message" => "Status updated successfully"]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database connection failed"]);
}
