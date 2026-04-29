document.addEventListener('DOMContentLoaded', () => {

    const loginForm   = document.getElementById('loginForm');
    const emailInput  = document.getElementById('email');
    const passInput   = document.getElementById('password');
    const eyeToggle   = document.getElementById('eyeToggle');
    const eyeIcon     = document.getElementById('eyeIcon');
    const submitBtn   = document.getElementById('submitBtn');
    const btnText     = document.getElementById('btnText');
    const btnIcon     = document.getElementById('btnIcon');
    const formAlert   = document.getElementById('formAlert');
    const alertMsg    = document.getElementById('alertMessage');
    const loginBox    = document.querySelector('.login-box');

    // ── If already authenticated, skip login ──────────────
    if (localStorage.getItem('eco2_authenticated') === 'true') {
        window.location.href = 'dashboard.html';
        return;
    }

    // ── Password visibility toggle ────────────────────────
    eyeToggle.addEventListener('click', () => {
        const isHidden = passInput.type === 'password';
        passInput.type = isHidden ? 'text' : 'password';
        eyeIcon.classList.toggle('fa-eye-slash', !isHidden);
        eyeIcon.classList.toggle('fa-eye', isHidden);
    });

    // ── Helper: show alert ────────────────────────────────
    function showAlert(message, type = 'error') {
        alertMsg.textContent = message;
        formAlert.style.display = 'flex';
        // Swap icon for success if needed
        const icon = formAlert.querySelector('i');
        if (icon) {
            icon.className = type === 'success'
                ? 'fa-solid fa-circle-check'
                : 'fa-solid fa-triangle-exclamation';
        }
        formAlert.style.borderColor = type === 'success' ? 'var(--accent-teal)' : '';
        formAlert.style.color       = type === 'success' ? 'var(--accent-teal)' : '';
    }

    function hideAlert() {
        formAlert.style.display = 'none';
    }

    // ── Helper: shake card ────────────────────────────────
    function shakeCard() {
        loginBox.classList.remove('shake');
        void loginBox.offsetWidth; // reflow
        loginBox.classList.add('shake');
        loginBox.addEventListener('animationend', () => {
            loginBox.classList.remove('shake');
        }, { once: true });
    }

    // ── Helper: reset button state ────────────────────────
    function resetBtn() {
        submitBtn.disabled = false;
        btnText.textContent = 'Se connecter';
        btnIcon.className = 'fa-solid fa-arrow-right';
        submitBtn.style.background = '';
        submitBtn.style.color = '';
    }

    // ── Clear alert on input ──────────────────────────────
    emailInput.addEventListener('input', hideAlert);
    passInput.addEventListener('input', hideAlert);

    // ── Form submission ───────────────────────────────────
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const email    = emailInput.value.trim();
        const password = passInput.value;

        // Client-side validation
        if (!email) {
            showAlert('Veuillez saisir votre adresse email.');
            shakeCard();
            emailInput.focus();
            return;
        }
        if (!email.includes('@')) {
            showAlert('Adresse email invalide.');
            shakeCard();
            emailInput.focus();
            return;
        }
        if (!password) {
            showAlert('Veuillez saisir votre mot de passe.');
            shakeCard();
            passInput.focus();
            return;
        }
        if (password.length < 4) {
            showAlert('Mot de passe trop court.');
            shakeCard();
            passInput.focus();
            return;
        }

        hideAlert();

        // ── Loading state ─────────────────────────────────
        submitBtn.disabled  = true;
        btnText.textContent = 'Connexion en cours…';
        btnIcon.className   = 'fa-solid fa-spinner fa-spin';

        try {
            const response = await fetch('login.php', {
                method:  'POST',
                headers: { 'Content-Type': 'application/json' },
                body:    JSON.stringify({ email, password }),
            });

            // Read raw text first to handle potential PHP error pages
            const rawText = await response.text();
            let data;
            try {
                data = JSON.parse(rawText);
            } catch (_) {
                console.error('Server returned non-JSON response:', rawText);
                const errorSnippet = rawText.substring(0, 200).replace(/<[^>]*>?/gm, '');
                showAlert('Erreur PHP/Base de données : ' + errorSnippet);
                shakeCard();
                resetBtn();
                return;
            }

            if (!response.ok) {
                const msg = data.error || 'Erreur de connexion. Veuillez réessayer.';
                showAlert(msg);
                shakeCard();
                resetBtn();
                return;
            }

            // ── Success ───────────────────────────────────
            loginBox.classList.add('success');
            btnText.textContent          = 'Accès autorisé';
            btnIcon.className            = 'fa-solid fa-check';
            submitBtn.style.background   = 'var(--accent-teal)';
            submitBtn.style.color        = 'var(--bg-deep)';

            // Persist auth data in localStorage
            localStorage.setItem('eco2_authenticated', 'true');
            localStorage.setItem('eco2_token',         data.token);
            localStorage.setItem('eco2_user_id',       data.user.id);
            localStorage.setItem('eco2_user_role',     data.user.role);
            localStorage.setItem('eco2_user_name',
                `${data.user.firstName || data.user.first_name} ${data.user.lastName || data.user.last_name}`);
            localStorage.setItem('eco2_user_email',      data.user.email);
            localStorage.setItem('eco2_user_dept',       data.user.department || '');

            // Redirect to dashboard
            setTimeout(() => {
                window.location.href = 'dashboard.html';
            }, 700);

        } catch (err) {
            console.error('Login fetch error:', err);
            showAlert('Impossible de contacter le serveur. Vérifiez que XAMPP (Apache & MySQL) est démarré.');
            shakeCard();
            resetBtn();
        }
    });

    // ── Tilt effect on the login card (desktop only) ──────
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
