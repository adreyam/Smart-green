document.addEventListener('DOMContentLoaded', () => {

    const form        = document.getElementById('registerForm');
    const alertBox    = document.getElementById('formAlert');
    const alertMsg    = document.getElementById('alertMessage');
    const successBox  = document.getElementById('formSuccess');
    const submitBtn   = document.getElementById('submitBtn');
    const btnText     = document.getElementById('btnText');
    const btnIcon     = document.getElementById('btnIcon');
    const loginBox    = document.querySelector('.login-box');

    const pwdInput    = document.getElementById('regPassword');
    const pwdConfirm  = document.getElementById('regPasswordConfirm');
    const pwdFill     = document.getElementById('pwdFill');
    const pwdHint     = document.getElementById('pwdHint');

    // ── Eye toggles ───────────────────────────────────────
    function toggleEye(btnId, iconId, inputId) {
        document.getElementById(btnId).addEventListener('click', () => {
            const input = document.getElementById(inputId);
            const icon  = document.getElementById(iconId);
            const show  = input.type === 'password';
            input.type  = show ? 'text' : 'password';
            icon.classList.toggle('fa-eye-slash', !show);
            icon.classList.toggle('fa-eye', show);
        });
    }
    toggleEye('eyeToggle1', 'eyeIcon1', 'regPassword');
    toggleEye('eyeToggle2', 'eyeIcon2', 'regPasswordConfirm');

    // ── Password strength ─────────────────────────────────
    pwdInput.addEventListener('input', () => {
        const v = pwdInput.value;
        let score = 0;
        if (v.length >= 8)           score++;
        if (v.length >= 12)          score++;
        if (/[A-Z]/.test(v))         score++;
        if (/[0-9]/.test(v))         score++;
        if (/[^A-Za-z0-9]/.test(v))  score++;

        const pct   = (score / 5) * 100;
        const color = score <= 1 ? '#ef4444'
                    : score <= 2 ? '#f59e0b'
                    : score <= 3 ? '#1a6dff'
                    :              '#00d68f';
        const label = score <= 1 ? 'Très faible'
                    : score <= 2 ? 'Faible'
                    : score <= 3 ? 'Correct'
                    : score <= 4 ? 'Fort'
                    :              'Très fort';

        pwdFill.style.width      = pct + '%';
        pwdFill.style.background = color;
        pwdHint.textContent      = `Force du mot de passe : ${label}`;
        pwdHint.style.color      = color;
    });

    // ── Alert helpers ─────────────────────────────────────
    function showAlert(msg) {
        alertMsg.textContent   = msg;
        alertBox.style.display = 'flex';
        successBox.style.display = 'none';
    }

    function clearAlert() { alertBox.style.display = 'none'; }

    function shakeBox() {
        loginBox.classList.remove('shake');
        void loginBox.offsetWidth;
        loginBox.classList.add('shake');
        setTimeout(() => {
            loginBox.classList.remove('shake');
        }, 400);
    }

    function resetBtn() {
        submitBtn.disabled      = false;
        btnText.textContent     = 'Créer mon compte';
        btnIcon.className       = 'fa-solid fa-arrow-right';
        submitBtn.style.background = '';
        submitBtn.style.color      = '';
    }

    // ── Clear alert on any input ──────────────────────────
    form.querySelectorAll('input, select').forEach(el => {
        el.addEventListener('input',  clearAlert);
        el.addEventListener('change', clearAlert);
    });

    // ── Form submit ───────────────────────────────────────
    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const firstName = document.getElementById('firstName').value.trim();
        const lastName  = document.getElementById('lastName').value.trim();
        const email     = document.getElementById('regEmail').value.trim();
        const dept      = document.getElementById('department').value.trim();
        const role      = document.getElementById('role').value.trim();
        const pwd       = pwdInput.value;
        const pwdC      = pwdConfirm.value;
        const terms     = document.getElementById('terms').checked;

        // Client-side validation
        if (!firstName)                        { showAlert('Le prénom est requis.');                                      shakeBox(); return; }
        if (!lastName)                         { showAlert('Le nom est requis.');                                         shakeBox(); return; }
        if (!email || !email.includes('@'))    { showAlert('Email institutionnel invalide.');                              shakeBox(); return; }
        if (!dept)                             { showAlert('Veuillez sélectionner un département.');                      shakeBox(); return; }
        if (!role)                             { showAlert('Veuillez sélectionner un rôle.');                             shakeBox(); return; }
        if (pwd.length < 8)                    { showAlert('Le mot de passe doit contenir au moins 8 caractères.');       shakeBox(); return; }
        if (pwd !== pwdC)                      { showAlert('Les mots de passe ne correspondent pas.');                    shakeBox(); return; }
        if (!terms)                            { showAlert("Veuillez accepter les conditions d'utilisation.");            shakeBox(); return; }

        clearAlert();

        // Loading state
        submitBtn.disabled  = true;
        btnText.textContent = 'Envoi en cours…';
        btnIcon.className   = 'fa-solid fa-spinner fa-spin';

        try {
            const response = await fetch('register.php', {
                method:  'POST',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ firstName, lastName, email, department: dept, role, password: pwd }),
            });

            // Read raw text first so we can log it if JSON parsing fails
            const rawText = await response.text();
            let data;
            try {
                data = JSON.parse(rawText);
            } catch (_) {
                console.error('Server returned non-JSON response:', rawText);
                // Show a snippet of the error to the user for easier debugging
                const errorSnippet = rawText.substring(0, 200).replace(/<[^>]*>?/gm, '');
                showAlert('Erreur PHP/Base de données : ' + errorSnippet);
                shakeBox();
                resetBtn();
                return;
            }

            if (!response.ok) {
                // Could be { error: "..." } or { errors: [...] }
                const msg = data.error
                    || (Array.isArray(data.errors) ? data.errors.join(' ') : 'Erreur lors de la création du compte.');
                showAlert(msg);
                shakeBox();
                resetBtn();
                return;
            }

            // ── Success ───────────────────────────────────
            btnText.textContent          = 'Demande envoyée !';
            btnIcon.className            = 'fa-solid fa-check';
            submitBtn.style.background   = 'var(--accent-purple)';
            submitBtn.style.color        = '#ffffff';

            alertBox.style.display   = 'none';
            successBox.style.display = 'flex';
            form.style.opacity       = '0.5';
            form.style.pointerEvents = 'none';

            // Redirect to login after a few seconds
            setTimeout(() => {
                window.location.href = 'smart-green-login.html';
            }, 2500);

        } catch (err) {
            // Network-level failure (server unreachable, CORS blocked, etc.)
            console.error('Register fetch error:', err);
            showAlert('Impossible de contacter le serveur. Vérifiez que XAMPP est démarré.');
            shakeBox();
            resetBtn();
        }
    });

    // ── Tilt effect on the register card (desktop only) ──────
    if (window.innerWidth > 960 && loginBox) {
        loginBox.addEventListener('mousemove', (e) => {
            const rect = loginBox.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const cx = rect.width  / 2;
            const cy = rect.height / 2;
            const rotX = ((y - cy) / cy) * -4;
            const rotY = ((x - cx) / cx) *  4;
            loginBox.style.transform  =
                `perspective(900px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
            loginBox.style.transition = 'none';
        });

        loginBox.addEventListener('mouseleave', () => {
            loginBox.style.transform  = '';
            loginBox.style.transition = 'transform 0.6s ease, box-shadow 0.6s ease';
        });
    }

});
