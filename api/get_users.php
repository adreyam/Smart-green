<?php
header("Content-Type: application/json; charset=utf-8");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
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
    
    // In a production app, we would validate the Bearer token here.
    // For this prototype, we'll assume the frontend only shows the page to admins
    // and sends an admin_id via query param or headers. We'll do a simple check.
    session_start();
    $admin_id = $_SESSION['eco2_user_id'] ?? null;
    $role = $_SESSION['eco2_user_role'] ?? null;
    
    if (!$admin_id || $role !== 'admin') {
        http_response_code(403);
        echo json_encode(["error" => "Forbidden. Admin access required."]);
        exit();
    }
    
    // Fetch all users except passwords
    $stmt = $pdo->prepare("SELECT id, first_name, last_name, email, department, role, status, created_at FROM users ORDER BY created_at DESC");
    $stmt->execute();
    $users = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    echo json_encode(["users" => $users]);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database connection failed"]);
}
