<?php
// ============================================================
//  register.php  –  Smart Green ECO² ENSIT
//  Accepts: POST JSON { firstName, lastName, email,
//                       department, role, password }
//  Returns: 201 JSON on success | 4xx JSON on error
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

// Only accept POST
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(["error" => "Method not allowed"]);
    exit();
}

// ── DB connection ─────────────────────────────────────────────
$host = "localhost";
$db = "smart_green_ensit";
$user = "root";
$pass = "";           // XAMPP default – no password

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

$firstName = trim($body['firstName'] ?? '');
$lastName = trim($body['lastName'] ?? '');
$email = trim($body['email'] ?? '');
$department = trim($body['department'] ?? '');
$role = trim($body['role'] ?? '');
$password = $body['password'] ?? '';

// ── Validation ────────────────────────────────────────────────
$errors = [];

if (empty($firstName))
    $errors[] = "Le prénom est requis.";
if (empty($lastName))
    $errors[] = "Le nom est requis.";
if (empty($email) || !filter_var($email, FILTER_VALIDATE_EMAIL))
    $errors[] = "Email invalide.";
if (empty($department))
    $errors[] = "Le département est requis.";
if (empty($role))
    $errors[] = "Le rôle est requis.";
if (strlen($password) < 8)
    $errors[] = "Le mot de passe doit contenir au moins 8 caractères.";

if (!empty($errors)) {
    http_response_code(422);
    echo json_encode(["errors" => $errors]);
    exit();
}

try {
    // ── Map frontend role labels → DB enum values ─────────────────
    $roleMap = [
        'Enseignant-Chercheur' => 'enseignant',
        'Personnel Administratif' => 'personnel',
        'Étudiant' => 'personnel',
        'Direction' => 'admin',
    ];
    $dbRole = $roleMap[$role] ?? 'personnel';

    // ── Check email not already registered ───────────────────────
    $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ? LIMIT 1");
    $stmt->execute([$email]);

    if ($stmt->fetch()) {
        http_response_code(409);
        echo json_encode(["error" => "Cet email est déjà utilisé."]);
        exit();
    }

    // ── Hash password & insert ────────────────────────────────────
    $passwordHash = password_hash($password, PASSWORD_BCRYPT);

    $stmt = $pdo->prepare("
        INSERT INTO users (first_name, last_name, email, password_hash, department, role, status)
        VALUES (?, ?, ?, ?, ?, ?, 'pending')
    ");
    $stmt->execute([$firstName, $lastName, $email, $passwordHash, $department, $dbRole]);
    $newUserId = $pdo->lastInsertId();

    // ── Return success ────────────────────────────────────────────
    http_response_code(201);
    echo json_encode([
        "message" => "Compte créé et connecté avec succès.",
        "user" => [
            "id" => $newUserId,
            "firstName" => $firstName,
            "lastName" => $lastName,
            "email" => $email,
            "department" => $department,
            "role" => $dbRole,
            "status" => "active"
        ]
    ]);

} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(["error" => "Erreur Base de Données : " . $e->getMessage()]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(["error" => "Erreur Serveur : " . $e->getMessage()]);
}