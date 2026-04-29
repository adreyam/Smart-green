<?php
// ============================================================
//  login.php  –  Smart Green ECO² ENSIT
//  Accepts: POST JSON { email, password }
//  Returns: 200 JSON { token, user } on success | 4xx on error
// ============================================================

header("Content-Type: application/json; charset=utf-8");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: POST, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type");

// Handle CORS preflight
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["error" => "Method not allowed"]);
    exit();
}

// ── DB connection ─────────────────────────────────────────────
$host = "localhost";
$db = "smart_green_ensit";
$user = "root";
$pass = "";

try {
    $pdo = new PDO(
        "mysql:host=$host;dbname=$db;charset=utf8mb4",
        $user,
        $pass,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Database connection failed"]);
    exit();
}

// ── Read JSON body ────────────────────────────────────────────
$body = json_decode(file_get_contents("php://input"), true);
$email = trim($body['email'] ?? '');
$password = $body['password'] ?? '';

// ── Basic validation ──────────────────────────────────────────
if (empty($email) || empty($password)) {
    http_response_code(422);
    echo json_encode(["error" => "Email et mot de passe requis."]);
    exit();
}

try {
    // ── Fetch user by email ───────────────────────────────────────
    $stmt = $pdo->prepare("
        SELECT id, first_name, last_name, email, password_hash, department, role, status
        FROM users
        WHERE email = ?
        LIMIT 1
    ");
    $stmt->execute([$email]);
    $userRow = $stmt->fetch(PDO::FETCH_ASSOC);

    // ── Check user exists and password matches ────────────────────
    if (!$userRow || !password_verify($password, $userRow['password_hash'])) {
        http_response_code(401);
        echo json_encode(["error" => "Email ou mot de passe incorrect."]);
        exit();
    }

    // ── Check account status ──────────────────────────────────────
    if ($userRow['status'] === 'pending') {
        http_response_code(403);
        echo json_encode(["error" => "Votre compte est en attente de validation par l'administrateur."]);
        exit();
    }

    if ($userRow['status'] === 'disabled') {
        http_response_code(403);
        echo json_encode(["error" => "Votre compte a été désactivé. Contactez l'administrateur."]);
        exit();
    }

    // ── Generate secure session token ────────────────────────────
    $token = bin2hex(random_bytes(32));   // 64-char hex token
    $expires = date('Y-m-d H:i:s', strtotime('+8 hours'));

    // Store token in sessions table (INSERT or UPDATE if row already exists)
    $stmt = $pdo->prepare("
        INSERT INTO sessions (user_id, token, expires_at)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE token = VALUES(token), expires_at = VALUES(expires_at)
    ");
    $stmt->execute([$userRow['id'], $token, $expires]);

    // ── Return success ────────────────────────────────────────────
    session_start();
    $_SESSION['eco2_user_id'] = $userRow['id'];
    $_SESSION['eco2_user_role'] = $userRow['role'];
    $_SESSION['eco2_user_name'] = $userRow['first_name'] . ' ' . $userRow['last_name'];
    $_SESSION['eco2_authenticated'] = true;

    http_response_code(200);
    echo json_encode([
        "message" => "Connexion réussie.",
        "token" => $token,
        "user" => [
            "id" => $userRow['id'],
            "firstName" => $userRow['first_name'],
            "lastName" => $userRow['last_name'],
            "email" => $userRow['email'],
            "department" => $userRow['department'],
            "role" => $userRow['role'],
        ]
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Erreur Base de Données : " . $e->getMessage()]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(["error" => "Erreur Serveur : " . $e->getMessage()]);
}
