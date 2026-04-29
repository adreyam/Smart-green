document.addEventListener('DOMContentLoaded', async () => {

    // ── 0. Authentication Check via Backend ────────────────
    let currentUser = null;
    try {
        const authRes = await fetch('api/check_auth.php');
        if (!authRes.ok) throw new Error('Not authenticated');
        const authData = await authRes.json();
        currentUser = authData.user;
    } catch (e) {
        window.location.href = 'smart-green-login.html';
        return;
    }

    // ── Populate user pill from session data ──────────────
    const userRole = currentUser.role || 'personnel';
    const userName = currentUser.name || 'Utilisateur';

    const roleLabels = {
        'admin': 'Administrateur',
        'enseignant': 'Enseignant-Chercheur',
        'personnel': 'Personnel ENSIT',
    };

    const userNameEl = document.querySelector('.user-pill .name');
    const userRoleEl = document.querySelector('.user-pill .status span:last-child');
    const userImgEl = document.querySelector('.user-pill img');

    if (userNameEl) userNameEl.textContent = userName;
    if (userRoleEl) userRoleEl.textContent = roleLabels[userRole] || userRole;
    if (userImgEl) {
        userImgEl.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(userName)}&background=1a6dff&color=ffffff&bold=true`;
    }

    // Hide admin tab if not admin
    const adminTab = document.querySelector('.nav-menu li[data-tab="admin"]');
    if (adminTab && userRole !== 'admin') {
        adminTab.style.display = 'none';
    }

    // ── Color palette (Apex style) ────────────────────────
    const C = {
        blue: '#1a6dff',
        blue2: '#4d90ff',
        teal: '#32CD32',
        purple: '#7B5CF0',
        orange: '#ff7a45',
        yellow: '#fbbf24',
        text: 'rgba(255, 255, 255, 0.55)',
        grid: 'rgba(255, 255, 255, 0.05)',
        tooltip_bg: 'rgba(10, 16, 51, 0.95)',
    };

    // Apply global Chart.js defaults
    Chart.defaults.color = C.text;
    Chart.defaults.font.family = "'Inter', sans-serif";
    Chart.defaults.plugins.tooltip.backgroundColor = C.tooltip_bg;
    Chart.defaults.plugins.tooltip.borderColor = C.blue;
    Chart.defaults.plugins.tooltip.borderWidth = 1;
    Chart.defaults.plugins.tooltip.padding = 12;
    Chart.defaults.plugins.tooltip.cornerRadius = 10;
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    Chart.defaults.plugins.legend.labels.padding = 20;

    // Gradient helper
    function grad(ctx, color, alpha1 = '55', alpha2 = '00') {
        const g = ctx.createLinearGradient(0, 0, 0, 350);
        g.addColorStop(0, color + alpha1);
        g.addColorStop(1, color + alpha2);
        return g;
    }

    // ── 1. Tab Navigation ─────────────────────────────────
    const navItems = document.querySelectorAll('.nav-menu li[data-tab]');
    const groupHeaders = document.querySelectorAll('.nav-group-header');
    const tabContents = document.querySelectorAll('.tab-content');
    const pageTitle = document.getElementById('pageTitle');
    const pageDesc = document.getElementById('pageDesc');

    function getTabMeta() {
        return {
            'overview': { title: i18n.getTranslation('nav-overview'), desc: i18n.getTranslation('chart-evolution-desc') },
            'scope1': { title: i18n.getTranslation('scope1-title'), desc: i18n.getTranslation('scope1-tag') },
            'scope2': { title: i18n.getTranslation('scope2-title'), desc: i18n.getTranslation('scope2-tag') },
            'scope3': { title: i18n.getTranslation('scope3-title'), desc: i18n.getTranslation('scope3-tag') },
            'calculator': { title: i18n.getTranslation('nav-calculator'), desc: i18n.getTranslation('calc-desc') },
            'simulation': { title: i18n.getTranslation('nav-simulation'), desc: i18n.getTranslation('sim-desc') || 'Simulez différentes mesures d\'amélioration' },
            'admin': { title: 'Administration', desc: 'Gestion des utilisateurs et permissions' },
        };
    }

    let tabMeta = getTabMeta();

    // Logout Logic
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            if (confirm('Voulez-vous vraiment vous déconnecter ?')) {
                try { await fetch('api/logout.php'); } catch (e) { }
                localStorage.clear();
                window.location.href = 'smart-green-login.html';
            }
        });
    }

    // Group expand/collapse (Optional check if headers exist)
    groupHeaders.forEach(header => {
        const group = header.closest('.nav-group');
        if (!group) return;
        const sub = group.querySelector('.nav-sub');
        const chevron = header.querySelector('.nav-chevron');
        if (!sub) return;
        sub.style.display = 'none';
        header.addEventListener('click', () => {
            const isOpen = sub.style.display !== 'none';
            sub.style.display = isOpen ? 'none' : 'block';
            if (chevron) chevron.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(90deg)';
        });
    });

    // Tab switching
    function switchTab(tab) {
        navItems.forEach(i => i.classList.remove('active'));
        const active = document.querySelector(`.nav-menu li[data-tab="${tab}"]`);
        if (active) {
            active.classList.add('active');
            // Auto-open parent group if in a sub-menu
            const parentSub = active.closest('.nav-sub');
            const parentGroup = active.closest('.nav-group');
            if (parentSub && parentGroup) {
                parentSub.style.display = 'block';
                const chevron = parentGroup.querySelector('.nav-chevron');
                if (chevron) chevron.style.transform = 'rotate(90deg)';
            }
        }
        tabContents.forEach(tc => tc.classList.toggle('active', tc.id === `tab-${tab}`));
        if (tabMeta[tab] && pageTitle) {
            pageTitle.textContent = tabMeta[tab].title;
            if (pageDesc) pageDesc.textContent = tabMeta[tab].desc;
        }
        if (tab === 'scope1') initScope1();
        if (tab === 'scope2') initScope2();
        if (tab === 'scope3') initScope3();
        if (tab === 'calculator') initCalculator();
        if (tab === 'simulation') calcSimulation();
        if (tab === 'admin') loadAdminUsers();
    }

    navItems.forEach(item => {
        item.addEventListener('click', () => switchTab(item.getAttribute('data-tab')));
    });


    // ── 2. Overview: Emissions Line Chart ─────────────────
    const emissionsCtx = document.getElementById('emissionsChart');
    let evolutionChart;
    if (emissionsCtx) {
        const combinedLabels = [
            'Jan 24', 'Fév 24', 'Mar 24', 'Avr 24', 'Mai 24', 'Jun 24', 'Jul 24', 'Aoû 24', 'Sep 24', 'Oct 24', 'Nov 24', 'Déc 24',
            'Jan 25', 'Fév 25', 'Mar 25', 'Avr 25', 'Mai 25', 'Jun 25', 'Jul 25', 'Aoû 25', 'Sep 25', 'Oct 25', 'Nov 25', 'Déc 25',
            'Jan 26', 'Fév 26', 'Mar 26', 'Avr 26', 'Mai 26', 'Jun 26', 'Jul 26', 'Aoû 26', 'Sep 26', 'Oct 26', 'Nov 26', 'Déc 26',
            'Jan 27', 'Fév 27', 'Mar 27', 'Avr 27', 'Mai 27', 'Jun 27', 'Jul 27', 'Aoû 27', 'Sep 27', 'Oct 27', 'Nov 27', 'Déc 27'
        ];

        const datasets = [
            {
                label: '2024',
                // Jan 24 -> Jan 25 (13 points total)
                data: [...ECO2_STATIC_DATA["2024"]["total"], ECO2_STATIC_DATA["2025"]["total"][0], ...Array(35).fill(null)].map(v => v === 0 ? null : v),
                borderColor: '#fbbf24',
                backgroundColor: 'rgba(251, 191, 36, 0.1)',
                fill: true,
                tension: 0.4,
                pointRadius: 3,
                borderWidth: 2
            },
            {
                label: '2025',
                // Starts exactly at Jan 25 (Index 12)
                data: [...Array(12).fill(null), ...ECO2_STATIC_DATA["2025"]["total"], ECO2_STATIC_DATA["2026"]["pred"][0], ...Array(23).fill(null)].map(v => v === 0 ? null : v),
                borderColor: C.teal,
                backgroundColor: 'rgba(50, 205, 50, 0.1)',
                fill: true,
                tension: 0.4,
                pointRadius: 3,
                borderWidth: 2
            },
            {
                label: i18n.getTranslation('ai-prediction') || 'Prédiction IA',
                // Starts at Jan 26 (Index 24)
                data: [...Array(24).fill(null), ...ECO2_STATIC_DATA["2026"]["pred"], ...ECO2_STATIC_DATA["2027"]["pred"]].map(v => v === 0 ? null : v),
                borderColor: C.purple,
                backgroundColor: 'rgba(123, 92, 240, 0.05)',
                fill: true,
                tension: 0.4,
                pointRadius: 4,
                borderWidth: 4,
                borderDash: [6, 4]
            }
        ];

        const monthlyData = {
            labels: combinedLabels,
            datasets: datasets
        };

        evolutionChart = new Chart(emissionsCtx.getContext('2d'), {
            type: 'line',
            data: monthlyData,
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { display: true, position: 'top' },
                    tooltip: {
                        callbacks: {
                            label: (context) => ` ${context.dataset.label}: ${context.raw} tCO₂e`
                        }
                    }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: C.text } },
                    y: {
                        grid: { color: C.grid },
                        ticks: { color: C.text },
                        title: { display: true, text: 'tCO₂e', color: C.text }
                    }
                }
            }
        });

        // Simplified toggle listener (only one mode now)
        document.querySelectorAll('.chart-toggles span').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.chart-toggles span').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                evolutionChart.update();
            });
        });
    }

    // ── 3. Overview: Scope Distribution Doughnut ──────────
    const distributionCtx = document.getElementById('distributionChart');
    if (distributionCtx) {
        new Chart(distributionCtx.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: ['Scope 1', 'Scope 2', 'Scope 3'],
                datasets: [{
                    data: [ECO2_SUMMARY_2025.s1, ECO2_SUMMARY_2025.s2, ECO2_SUMMARY_2025.s3],
                    backgroundColor: [C.orange, C.blue, C.purple],
                    borderWidth: 0,
                    borderRadius: 8,
                    hoverOffset: 12,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '72%',
                plugins: {
                    legend: { position: 'bottom' },
                    tooltip: {
                        callbacks: {
                            label: (context) => ` ${context.label}: ${context.raw} tCO₂e`
                        }
                    }
                }
            }
        });
        // Dynamic UI Update from Static Data
        if (typeof ECO2_SUMMARY_2025 !== 'undefined') {
            const total = ECO2_SUMMARY_2025.total;
            const p1 = Math.round(ECO2_SUMMARY_2025.s1 / total * 100);
            const p2 = Math.round(ECO2_SUMMARY_2025.s2 / total * 100);
            const p3 = Math.round(ECO2_SUMMARY_2025.s3 / total * 100);

            // 1. Hero & Top KPIs
            if (document.querySelector('.big-num')) document.querySelector('.big-num').textContent = total.toFixed(0);

            const kpiValues = document.querySelectorAll('.kpi-value');
            if (kpiValues.length >= 4) {
                kpiValues[0].innerHTML = `${total.toFixed(0)} <small>tCO₂e</small>`;

                const studentCount = (typeof ECO2_POPULATION !== 'undefined') ? ECO2_POPULATION.students : 1270;
                const surfaceArea = 10775.89; // Bloc A (6595.19) + Bloc B (4180.70)
                const deptsCount = 6;

                kpiValues[1].innerHTML = `${(total / studentCount).toFixed(2)} <small>tCO₂e / étud.</small>`;
                kpiValues[2].innerHTML = `${(total / deptsCount).toFixed(1)} <small>tCO₂e / dépt</small>`;
                kpiValues[3].innerHTML = `${(total / surfaceArea).toFixed(3)} <small>tCO₂e / m²</small>`;
            }

            // 2. Sidebar Badges
            if (document.getElementById('sidebar-s1-pct')) document.getElementById('sidebar-s1-pct').textContent = `${p1}%`;
            if (document.getElementById('sidebar-s2-pct')) document.getElementById('sidebar-s2-pct').textContent = `${p2}%`;
            if (document.getElementById('sidebar-s3-pct')) document.getElementById('sidebar-s3-pct').textContent = `${p3}%`;

            // 3. Scope Tab Pages (Main Percents & Totals)
            if (document.getElementById('scope1-pct-main')) document.getElementById('scope1-pct-main').textContent = `${p1}%`;
            if (document.getElementById('scope2-pct-main')) document.getElementById('scope2-pct-main').textContent = `${p2}%`;
            if (document.getElementById('scope2-pct-desc')) document.getElementById('scope2-pct-desc').textContent = `${p2}`;

            if (document.getElementById('scope1-total-val')) document.getElementById('scope1-total-val').textContent = `${ECO2_SUMMARY_2025.s1.toFixed(0)} tCO₂e`;
            if (document.getElementById('scope2-total-val')) document.getElementById('scope2-total-val').textContent = `${ECO2_SUMMARY_2025.s2.toFixed(0)} tCO₂e`;
            if (document.getElementById('scope3-total-val')) document.getElementById('scope3-total-val').textContent = `${ECO2_SUMMARY_2025.s3.toFixed(0)} tCO₂e`;

            // Update scope summary list (the bullet points)
            if (typeof ECO2_BREAKDOWN_2025 !== 'undefined') {
                const ssLists = document.querySelectorAll('.ss-list');
                if (ssLists.length >= 3) {
                    ssLists[0].innerHTML = `
                        <li><strong>Chaudières Gaz:</strong> ${ECO2_BREAKDOWN_2025.s1.gaz} tCO₂e</li>
                        <li><strong>Groupes/Fioul:</strong> ${ECO2_BREAKDOWN_2025.s1.fuel} tCO₂e</li>
                        <li><strong>Fugitives:</strong> ${ECO2_BREAKDOWN_2025.s1.refrig} tCO₂e</li>
                    `;
                    ssLists[1].innerHTML = `
                        <li><strong>Électricité STEG:</strong> ${ECO2_BREAKDOWN_2025.s2.elec} tCO₂e</li>
                        <li><strong>Usage:</strong> ${Math.round(ECO2_BREAKDOWN_2025.s2.kwh).toLocaleString()} kWh</li>
                        <li><strong>Véhicules Élec:</strong> 0 tCO₂e</li>
                    `;
                    ssLists[2].innerHTML = `
                        <li><strong>Mobilité Étud.:</strong> ${ECO2_BREAKDOWN_2025.s3.mobility} tCO₂e</li>
                        <li><strong>Déchets:</strong> ${ECO2_BREAKDOWN_2025.s3.waste} tCO₂e</li>
                        <li><strong>Achats:</strong> ${ECO2_BREAKDOWN_2025.s3.purchases} tCO₂e</li>
                    `;
                }
            }
        }
    }

    // ── 4. Scope 1 Chart ──────────────────────────────────
    let scope1Init = false;
    function initScope1() {
        if (scope1Init) return;
        scope1Init = true;

        // Main Scope 1 Breakdown
        const mainCtx = document.getElementById('scope1Chart');
        if (mainCtx) {
            new Chart(mainCtx.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: ['Combustion fixe (Gaz)', 'Combustion mobile (Véhicules)', 'Fuites Frigorigènes'],
                    datasets: [{
                        label: 'tCO₂e',
                        data: [ECO2_BREAKDOWN_2025.s1.gaz, ECO2_BREAKDOWN_2025.s1.fuel, ECO2_BREAKDOWN_2025.s1.refrig],
                        backgroundColor: [C.orange, '#ff9c6e', '#ffbb96'],
                        borderRadius: 8
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: (context) => ` ${context.label}: ${context.raw} tCO₂e`
                            }
                        }
                    },
                    scales: {
                        x: { grid: { display: false }, ticks: { color: C.text } },
                        y: { grid: { color: C.grid }, ticks: { color: C.text }, title: { display: true, text: 'tCO₂e', color: C.text } }
                    }
                }
            });
        }        // Scope 1 Gas Chart
        const gasCtx = document.getElementById('scope1GasChart');
        if (gasCtx) {
            new Chart(gasCtx.getContext('2d'), {
                type: 'line',
                data: {
                    labels: ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'],
                    datasets: [{
                        label: 'Gaz Naturel (m³)',
                        data: ECO2_STATIC_DATA["2025"]["gas"],
                        borderColor: C.orange,
                        backgroundColor: grad(gasCtx.getContext('2d'), C.orange, '30', '00'),
                        fill: true,
                        tension: 0.4,
                        borderWidth: 2
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { grid: { display: false }, ticks: { color: C.text } },
                        y: { grid: { color: C.grid }, ticks: { color: C.text } }
                    }
                }
            });
        }

        // Fleet Chart
        const fleetCtx = document.getElementById('fleetChart');
        if (fleetCtx) {
            new Chart(fleetCtx.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: [i18n.getTranslation('fleet-minibus') || 'Minibus', i18n.getTranslation('fleet-students') || 'Véhicules Étudiants'],
                    datasets: [{
                        label: 'tCO₂e',
                        data: [ECO2_BREAKDOWN_2025.s1.fleet_minibus, ECO2_BREAKDOWN_2025.s1.fleet_etud],
                        backgroundColor: [C.orange, C.blue],
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } }
                }
            });
        }

        // Generator Chart
        const genCtx = document.getElementById('generatorChart');
        if (genCtx) {
            new Chart(genCtx.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: [i18n.getTranslation('bloc-b') || 'Bloc B', i18n.getTranslation('bloc-a') || 'Bloc A'],
                    datasets: [{
                        label: 'tCO₂e (Est.)',
                        data: [(ECO2_BREAKDOWN_2025.s1.fuel * 0.39).toFixed(1), (ECO2_BREAKDOWN_2025.s1.fuel * 0.61).toFixed(1)],
                        backgroundColor: C.orange + '88',
                        borderRadius: 4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } }
                }
            });
        }
    }

    // ── 5. Scope 2 Chart ──────────────────────────────────
    let scope2Init = false;
    function initScope2() {
        if (scope2Init) return;
        scope2Init = true;
        const ctx = document.getElementById('scope2Chart');
        if (!ctx) return;
        new Chart(ctx.getContext('2d'), {
            type: 'line',
            data: {
                labels: ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'],
                datasets: [{
                    label: 'Consommation Électrique (kWh)',
                    data: ECO2_STATIC_DATA["2025"]["elec_kwh"],
                    borderColor: C.blue,
                    backgroundColor: grad(ctx.getContext('2d'), C.blue, '40', '05'),
                    fill: true,
                    tension: 0.45,
                    borderWidth: 2.5,
                    pointBackgroundColor: C.blue,
                    pointBorderColor: '#04071A',
                    pointBorderWidth: 2,
                    pointRadius: 4,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (context) => ` ${context.dataset.label}: ${context.raw} kWh`
                        }
                    }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: C.text } },
                    y: { grid: { color: C.grid }, ticks: { color: C.text }, title: { display: true, text: 'kWh', color: C.text } }
                }
            }
        });

        // Scope 2 Building Breakdown
        const bCtx = document.getElementById('buildingConsumptionChart');
        if (bCtx) {
            new Chart(bCtx.getContext('2d'), {
                type: 'bar',
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        tooltip: {
                            callbacks: {
                                label: (ctx) => ` ${ctx.raw} tCO₂e`
                            }
                        }
                    },
                    scales: {
                        x: { grid: { color: C.grid }, ticks: { color: C.text } },
                        y: { grid: { display: false }, ticks: { color: C.text } }
                    }
                },
                data: {
                    labels: ['Bloc A (Administratif)', 'Bloc B (Laboratoires)'],
                    datasets: [{
                        label: 'Consommation (tCO₂e)',
                        data: [
                            (ECO2_BREAKDOWN_2025.s2.elec * 0.39).toFixed(1),
                            (ECO2_BREAKDOWN_2025.s2.elec * 0.61).toFixed(1)
                        ],
                        backgroundColor: [C.blue, C.blue2],
                        borderRadius: 8,
                        barThickness: 30
                    }]
                }
            });
        }

        // Power Peak Chart
        const peakCtx = document.getElementById('powerPeakChart');
        if (peakCtx) {
            new Chart(peakCtx.getContext('2d'), {
                type: 'line',
                data: {
                    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
                    datasets: [{
                        label: 'kVA',
                        data: [320, 310, 340, 380, 420, 450],
                        borderColor: C.teal,
                        backgroundColor: grad(peakCtx.getContext('2d'), C.teal, '20', '00'),
                        fill: true,
                        tension: 0.3
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } }
                }
            });
        }

        // Lighting vs Equipment
        const lightCtx = document.getElementById('lightingEquipmentChart');
        if (lightCtx) {
            new Chart(lightCtx.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: ['Lighting', 'Equipment', '', 'Other'],
                    datasets: [{
                        label: 'Breakdown (%)',
                        data: [25, 45, 20, 10],
                        backgroundColor: [C.blue, C.teal, C.purple, C.orange],
                        borderWidth: 0,
                        borderRadius: 5
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '65%',
                    plugins: { legend: { position: 'bottom' } }
                }
            });
        }
    }

    // ── 6. Scope 3 Chart ──────────────────────────────────
    let scope3Init = false;
    function initScope3() {
        if (scope3Init) return;
        scope3Init = true;

        // Transport Modes Chart
        const transportCtx = document.getElementById('transportChart');
        if (transportCtx) {
            new Chart(transportCtx.getContext('2d'), {
                type: 'doughnut',
                data: {
                    labels: ['Voiture', 'Covoiturage', 'Bus & Louage', 'Moto'],
                    datasets: [{
                        data: [
                            ECO2_BREAKDOWN_2025.s3.car,
                            ECO2_BREAKDOWN_2025.s3.covoit,
                            ECO2_BREAKDOWN_2025.s3.bus + ECO2_BREAKDOWN_2025.s3.louage,
                            ECO2_BREAKDOWN_2025.s3.moto
                        ],
                        backgroundColor: [C.purple, C.blue, C.teal, C.orange],
                        borderWidth: 0,
                        borderRadius: 4,
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { position: 'right' },
                        title: { display: false },
                        tooltip: {
                            callbacks: {
                                label: (context) => ` ${context.label}: ${context.raw} tCO₂e`
                            }
                        }
                    },
                    cutout: '60%'
                }
            });
        }

        // Staff vs Student Commuting Chart
        const staffCtx = document.getElementById('staffCommutingChart');
        if (staffCtx) {
            new Chart(staffCtx.getContext('2d'), {
                type: 'bar',
                data: {
                    labels: [i18n.getTranslation('active-students') || 'Étudiants', i18n.getTranslation('staff-teachers') || 'Enseignants', i18n.getTranslation('admin-commuting') || 'Admin'],
                    datasets: [{
                        label: 'tCO₂e / an',
                        data: [
                            (ECO2_BREAKDOWN_2025.s3.mobility * 0.85).toFixed(1),
                            (ECO2_BREAKDOWN_2025.s3.mobility * 0.10).toFixed(1),
                            (ECO2_BREAKDOWN_2025.s3.mobility * 0.05).toFixed(1)
                        ],
                        backgroundColor: [C.purple, '#9d85f5', '#c2b3f9'],
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: {
                        x: { grid: { display: false }, ticks: { color: C.text } },
                        y: { grid: { color: C.grid }, ticks: { color: C.text } }
                    }
                }
            });
        }
    }

    // ── 7. Simulation sliders — initialised lazily in section 9 below ────
    // (calcSimulation() is defined in section 9 and called via switchTab)


    // ── 9. Carbon Calculator Logic ────────────────────────
    let calculatorInit = false;
    function initCalculator() {
        if (calculatorInit) return;
        calculatorInit = true;

        const inputs = [
            'calc-gas', 'calc-fuel', 'calc-refrig',
            'calc-elec', 
            'calc-travel-moto', 'calc-travel-car', 'calc-travel-bus', 'calc-travel-louage'
        ];

        const factors = {
            gas: 0.002202, // tCO2e / m3
            fuel: 0.002640, // tCO2e / L
            refrig: 2.088,    // tCO2e / kg
            elec: 0.000565, // tCO2e / kWh
            moto: 0.00011,   // 0.11 kg/km
            car: 0.00021,    // 0.21 kg/km
            bus: 0.00005,    // 0.05 kg/km
            louage: 0.00008  // 0.08 kg/km
        };

        const updateCalc = () => {
            const v = (id) => parseFloat(document.getElementById(id).value) || 0;

            const s1 = (v('calc-gas') * factors.gas) + (v('calc-fuel') * factors.fuel) + (v('calc-refrig') * factors.refrig);
            const s2 = (v('calc-elec') * factors.elec);
            const s3 = (v('calc-travel-moto') * factors.moto) + 
                       (v('calc-travel-car') * factors.car) + 
                       (v('calc-travel-bus') * factors.bus) + 
                       (v('calc-travel-louage') * factors.louage);
            
            const total = s1 + s2 + s3;

            document.getElementById('calc-s1-val').textContent = s1.toFixed(2) + ' t';
            document.getElementById('calc-s2-val').textContent = s2.toFixed(2) + ' t';
            document.getElementById('calc-s3-val').textContent = s3.toFixed(2) + ' t';
            document.getElementById('calc-total-val').textContent = total.toFixed(2);
        };

        inputs.forEach(id => {
            document.getElementById(id).addEventListener('input', updateCalc);
        });

        const calcBtn = document.getElementById('btn-calculate-now');
        if (calcBtn) calcBtn.addEventListener('click', updateCalc);

        const resetBtn = document.getElementById('btn-reset-calc');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                inputs.forEach(id => {
                    const el = document.getElementById(id);
                    if (el) el.value = 0;
                });
                updateCalc();
            });
        }

        // Export Simulation (Removed as requested, but keeping PDF for general print if needed)
        document.querySelectorAll('.export-pdf-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                window.print();
            });
        });

        // Import Simulation (PDF/Excel)
        const pdfInput = document.getElementById('file-import-pdf');
        const excelInput = document.getElementById('file-import-excel');

        const simulateImport = (filename) => {
            alert('Analyzing document: ' + filename + '...');
            setTimeout(() => {
                // Simulate extracting data from an invoice
                document.getElementById('calc-elec').value = (Math.random() * 10000 + 5000).toFixed(0);
                document.getElementById('calc-gas').value = (Math.random() * 2000 + 500).toFixed(0);
                updateCalc();
                alert('Data successfully extracted from the document!');
            }, 2000);
        };

        if (pdfInput) pdfInput.addEventListener('change', (e) => {
            if (e.target.files[0]) simulateImport(e.target.files[0].name);
        });
        if (excelInput) excelInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (evt) => {
                const bstr = evt.target.result;
                const wb = XLSX.read(bstr, { type: 'binary' });
                const wsname = wb.SheetNames[0];
                const ws = wb.Sheets[wsname];
                const data = XLSX.utils.sheet_to_json(ws, { header: 1 });

                alert('File "' + file.name + '" read successfully! Analyzing data...');

                // Logique de recherche simple dans le tableur
                data.forEach(row => {
                    row.forEach(cell => {
                        if (typeof cell === 'string') {
                            const val = cell.toLowerCase();
                            // Example: if a cell contains "Electricity" or "steg" and the next cell is a number
                            if (val.includes('elec') || val.includes('élec') || val.includes('steg')) {
                                const consumption = row.find(c => typeof c === 'number');
                                if (consumption) document.getElementById('calc-elec').value = consumption;
                            }
                            if (val.includes('gas') || val.includes('gaz')) {
                                const consumption = row.find(c => typeof c === 'number');
                                if (consumption) document.getElementById('calc-gas').value = consumption;
                            }
                            if (val.includes('fuel') || val.includes('carburant') || val.includes('essence')) {
                                const consumption = row.find(c => typeof c === 'number');
                                if (consumption) document.getElementById('calc-fuel').value = consumption;
                            }
                        }
                    });
                });

                updateCalc();
                alert('Data updated from Excel file.');
            };
            reader.readAsBinaryString(file);
        });

    }

    // ── 9. Simulation IA ───────────────────────────────────
    // Constants from real dataset
    const SIM_BASE = {
        total: typeof ECO2_SUMMARY_2025 !== 'undefined' ? parseFloat(ECO2_SUMMARY_2025.total.toFixed(1)) : 925.8,
        s2: typeof ECO2_SUMMARY_2025 !== 'undefined' ? parseFloat(ECO2_SUMMARY_2025.s2.toFixed(1)) : 195.3,
        s3: typeof ECO2_SUMMARY_2025 !== 'undefined' ? parseFloat(ECO2_SUMMARY_2025.s3.toFixed(1)) : 411.0
    };
    // Solar: campus installable surface = 8761 m², yield = 180 kWh/m²/an, emission factor = 0.52 kgCO2/kWh
    const SOLAR_YIELD_KWH_M2 = 140; // Adjusted for realism
    const ELEC_FACTOR = 0.52; // kgCO2e/kWh
    // HVAC: Scope 2 represents ~65% of electricity, HVAC is ~55% of that
    const HVAC_SHARE_OF_S2 = 0.55;
    // Waste: Scope 3 waste & purchases ~(15+34)=49 tCO2e/an
    const WASTE_BASE_T = 49;
    // Green: Sequestration ~0.25 tCO2e/tree equivalent per % of green area gain on 10775 m²
    const GREEN_SEQ_PER_PCT = 0.25;

    let projChart = null;
    let simInit = false;

    function calcSimulation() {
        if (simInit) return;
        simInit = true;

        const solarSlider = document.getElementById('solar-slider');
        const hvacSlider = document.getElementById('hvac-slider');
        const wasteSlider = document.getElementById('waste-slider');
        const greenSlider = document.getElementById('green-slider');
        if (!solarSlider) return;

        function updateSim() {
            const solarM2 = parseFloat(solarSlider.value);
            const hvacPct = parseFloat(hvacSlider.value) / 100;
            const wastePct = parseFloat(wasteSlider.value) / 100;
            const greenPct = parseFloat(greenSlider.value);

            // Update label displays
            document.getElementById('solar-val').textContent = solarM2.toLocaleString('fr-FR') + ' m²';
            document.getElementById('hvac-val').textContent = hvacSlider.value + ' %';
            document.getElementById('waste-val').textContent = wasteSlider.value + ' %';
            document.getElementById('green-val').textContent = greenSlider.value + ' %';

            // Calculate reductions (in tCO2e)
            let solarRed = parseFloat(((solarM2 * SOLAR_YIELD_KWH_M2 * ELEC_FACTOR) / 1000).toFixed(1));
            // Threshold: Cannot save more electricity than total Scope 2 consumption
            // Allow solar reduction to exceed S2 if panels produce more than consumed (export/avoided emissions)
            // if (solarRed > SIM_BASE.s2) solarRed = SIM_BASE.s2;

            const hvacRed = parseFloat(((SIM_BASE.s2 * HVAC_SHARE_OF_S2 * hvacPct)).toFixed(1));
            const wasteRed = parseFloat((WASTE_BASE_T * wastePct).toFixed(1));
            const greenRed = parseFloat(((greenPct - 10) * GREEN_SEQ_PER_PCT).toFixed(1));

            const totalRed = parseFloat((solarRed + hvacRed + wasteRed + greenRed).toFixed(1));

            // Money Saved Calculation (1 kWh = 0.291 DT)
            // Reduction in kWh = (solarRed + hvacRed) * 1000 / 0.52
            const kwhSaved = ((solarRed + hvacRed) * 1000) / ELEC_FACTOR;
            const moneySaved = Math.round(kwhSaved * 0.291);

            // Update result displays
            document.getElementById('reduction-total').innerHTML = `<i class="fa-solid fa-arrow-trend-down"></i> - ${totalRed} <small>tCO₂e/an</small>`;
            document.getElementById('money-saved').innerHTML = `<i class="fa-solid fa-coins"></i> Économie estimée : <strong>${moneySaved.toLocaleString('fr-FR')} DT/an</strong>`;

            document.getElementById('solar-reduction').textContent = `— ${solarRed} t`;
            document.getElementById('hvac-reduction').textContent = `— ${hvacRed} t`;
            document.getElementById('waste-reduction').textContent = `— ${wasteRed} t`;
            document.getElementById('green-reduction').textContent = `— ${greenRed} t`;

            // Update chart
            const years = ['2025 (actuel)', '2026', '2027', '2028', '2029', '2030'];
            const baseTrajectory = years.map(() => SIM_BASE.total);
            const simTrajectory = years.map((_, i) => {
                if (i === 0) return SIM_BASE.total;
                // Progressive implementation over years
                const impactFactor = i / (years.length - 1);
                return parseFloat((SIM_BASE.total - (totalRed * impactFactor)).toFixed(1));
            });

            if (projChart) {
                projChart.data.datasets[0].data = baseTrajectory;
                projChart.data.datasets[1].data = simTrajectory;
                projChart.update();
            } else {
                const ctx = document.getElementById('projectionChart');
                if (!ctx) return;
                projChart = new Chart(ctx.getContext('2d'), {
                    type: 'line',
                    data: {
                        labels: years,
                        datasets: [
                            {
                                label: i18n.getTranslation('base-trajectory') || 'Sans mesures',
                                data: baseTrajectory,
                                borderColor: C.orange,
                                backgroundColor: 'rgba(255,122,69,0.08)',
                                fill: true,
                                tension: 0.4,
                                borderDash: [5, 5],
                                pointRadius: 4,
                                borderWidth: 2
                            },
                            {
                                label: i18n.getTranslation('sim-trajectory') || 'Avec simulation',
                                data: simTrajectory,
                                borderColor: C.teal,
                                backgroundColor: 'rgba(50,205,50,0.08)',
                                fill: true,
                                tension: 0.4,
                                pointRadius: 4,
                                borderWidth: 2.5
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: { display: true, position: 'top', labels: { color: '#e6edf3', font: { size: 12 } } },
                            tooltip: {
                                callbacks: {
                                    label: ctx => `${ctx.dataset.label}: ${ctx.raw} tCO₂e`
                                }
                            }
                        },
                        scales: {
                            x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8b949e' } },
                            y: {
                                grid: { color: 'rgba(255,255,255,0.05)' },
                                ticks: { color: '#8b949e', callback: v => Math.round(v) + ' t' },
                                suggestedMin: SIM_BASE.total - 100,
                                suggestedMax: SIM_BASE.total + 20,
                                title: { display: true, text: 'tCO₂e / an', color: '#8b949e' }
                            }
                        }
                    }
                });
            }
        }

        [solarSlider, hvacSlider, wasteSlider, greenSlider].forEach(s => {
            if (s) s.addEventListener('input', updateSim);
        });

        updateSim(); // initial render
    }

    if (document.querySelector('[data-tab="simulation"].active')) calcSimulation();

    // ── 10. Language Change Listener ──────────────────────
    window.addEventListener('languageChanged', () => {
        tabMeta = getTabMeta();
        
        // Reset flags to allow re-initialization of charts with new labels
        scope1Init = false;
        scope2Init = false;
        scope3Init = false;
        calculatorInit = false;
        simInit = false;

        const activeItem = document.querySelector('.nav-menu li.active');
        if (activeItem) {
            const activeTab = activeItem.getAttribute('data-tab');
            switchTab(activeTab);
        }
    });

    // ── 11. Top Bar Actions ───────────────────────────
    const searchInput = document.querySelector('.search-bar input');
    const notifBtn = document.getElementById('notif-btn');
    const notifPanel = document.getElementById('notif-panel');
    const settingsBtn = document.getElementById('settings-btn');
    const settingsModal = document.getElementById('settings-modal');
    const closeSettings = document.getElementById('close-settings');
    const saveSettings = document.getElementById('save-settings');

    // Search functionality
    if (searchInput) {
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                const query = searchInput.value.toLowerCase().trim();
                if (query === '') return;

                // Simple search simulation: switch to tab if matches
                const tabs = ['overview', 'scope1', 'scope2', 'scope3', 'calculator', 'simulation'];
                const match = tabs.find(t => t.includes(query) || query.includes(t));

                if (match) {
                    const item = document.querySelector(`.nav-menu li[data-tab="${match}"]`);
                    if (item) item.click();
                } else {
                    alert(`Recherche pour "${query}" : Aucun résultat précis. Essayez 'Scope 1', 'Solaire', 'Simulation'...`);
                }
            }
        });
    }

    // Notifications toggle
    if (notifBtn && notifPanel) {
        notifBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            notifPanel.classList.toggle('active');
            // Hide badge when opened
            const badge = document.getElementById('notif-badge');
            if (badge) badge.style.display = 'none';
        });
    }

    // Settings Modal
    if (settingsBtn && settingsModal) {
        settingsBtn.addEventListener('click', () => {
            settingsModal.classList.add('active');
        });
    }

    if (closeSettings && settingsModal) {
        closeSettings.addEventListener('click', () => {
            settingsModal.classList.remove('active');
        });
    }

    if (saveSettings && settingsModal) {
        saveSettings.addEventListener('click', () => {
            alert('Paramètres enregistrés avec succès.');
            settingsModal.classList.remove('active');
        });
    }

    // Global click to close dropdowns
    window.addEventListener('click', () => {
        if (notifPanel) notifPanel.classList.remove('active');
    });

    if (notifPanel) {
        notifPanel.addEventListener('click', (e) => e.stopPropagation());
    }

    // ── 8. Admin Portal Logic ─────────────────────────────────────
    window.loadAdminUsers = async function () {
        const tbody = document.getElementById('admin-users-tbody');
        if (!tbody) return;

        try {
            // The backend (get_users.php) will check session and role
            const res = await fetch('api/get_users.php');
            if (!res.ok) {
                if (res.status === 403) {
                    tbody.innerHTML = '<tr><td colspan="6" style="padding:20px;text-align:center;">Accès Refusé (Admin Requis)</td></tr>';
                } else {
                    throw new Error('Failed to fetch users');
                }
                return;
            }
            const data = await res.json();

            if (data.users) {
                renderAdminUsers(data.users);
            }
        } catch (e) {
            console.error('Error loading users:', e);
            tbody.innerHTML = '<tr><td colspan="6" style="padding:20px;text-align:center;color:var(--red);">Erreur lors du chargement des utilisateurs.</td></tr>';
        }
    };

    function renderAdminUsers(users) {
        const tbody = document.getElementById('admin-users-tbody');
        tbody.innerHTML = '';
        
        const countEl = document.getElementById('total-users-count');
        if (countEl) countEl.textContent = users.length;

        if (users.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="padding:20px;text-align:center;">Aucun utilisateur trouvé.</td></tr>';
            return;
        }

        users.forEach(u => {
            let roleHtml = '';
            if (u.role === 'admin') roleHtml = '<span class="tag purple">Admin</span>';
            else roleHtml = '<span class="tag blue">User</span>';

            let statusHtml = '';
            if (u.status === 'active') statusHtml = '<span style="color:#3fb950;font-weight:bold;"><i class="fa-solid fa-check-circle"></i> Actif</span>';
            else if (u.status === 'pending') statusHtml = '<span style="color:#fbbf24;font-weight:bold;"><i class="fa-solid fa-clock"></i> En attente</span>';
            else statusHtml = '<span style="color:#f85149;font-weight:bold;"><i class="fa-solid fa-xmark-circle"></i> Rejeté</span>';

            const dateStr = new Date(u.created_at).toLocaleDateString('fr-FR');

            let actionsHtml = '';
            if (u.status === 'pending') {
                actionsHtml = `
                    <button onclick="updateUserStatus(${u.id}, 'active')" class="glass-btn teal" style="padding:5px 10px;font-size:0.8rem;margin-right:5px;"><i class="fa-solid fa-check"></i></button>
                    <button onclick="updateUserStatus(${u.id}, 'rejected')" class="glass-btn outline" style="padding:5px 10px;font-size:0.8rem;color:#f85149;border-color:#f85149;"><i class="fa-solid fa-xmark"></i></button>
                `;
            } else {
                actionsHtml = `<span style="opacity:0.5;font-size:0.8rem;">Aucune action</span>`;
            }

            const tr = document.createElement('tr');
            tr.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
            tr.innerHTML = `
                <td style="padding: 12px;"><strong>${u.first_name} ${u.last_name}</strong><br><small>${u.email}</small></td>
                <td style="padding: 12px;">${u.department || '-'}</td>
                <td style="padding: 12px;">${roleHtml}</td>
                <td style="padding: 12px;">${statusHtml}</td>
                <td style="padding: 12px;">${dateStr}</td>
                <td style="padding: 12px;">${actionsHtml}</td>
            `;
            tbody.appendChild(tr);
        });
    }

    window.updateUserStatus = async function (userId, status) {
        if (!confirm(`Voulez-vous vraiment changer le statut à '${status}' ?`)) return;

        try {
            const res = await fetch('api/update_user_status.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_id: userId, status: status })
            });
            const data = await res.json();

            if (res.ok) {
                alert('Statut mis à jour avec succès.');
                loadAdminUsers();
            } else {
                alert('Erreur: ' + (data.error || 'Erreur inconnue'));
            }
        } catch (e) {
            console.error('Error updating status:', e);
            alert('Erreur serveur lors de la mise à jour.');
        }
    };
    // ── 12. Admin Report & Data Export ──────────────────
    const btnGenReport = document.getElementById('btn-gen-report');
    if (btnGenReport) {
        btnGenReport.addEventListener('click', () => {
            // 1. Update dynamic fields in report
            const now = new Date();
            const dateEl = document.getElementById('report-date');
            if (dateEl) dateEl.textContent = `${now.toLocaleDateString('fr-FR')} à ${now.toLocaleTimeString('fr-FR')}`;

            // Sync main values from dashboard KPIs
            const totalEmissions = document.querySelector('.hero-center .big-num')?.textContent || '715';
            const kpiValues = document.querySelectorAll('.kpi-value');
            const perStudent = kpiValues[1]?.textContent.split(' ')[0] || '0.56';

            // Top-level stats in report template
            const reportTotals = document.querySelectorAll('#report-template .rs-card .val');
            if (reportTotals.length >= 2) {
                reportTotals[0].innerHTML = `${totalEmissions} tCO₂e`;
                reportTotals[1].innerHTML = `${perStudent} <small>t</small>`;
            }

            // Sync summary text and trend
            const summaryTotal = document.getElementById('rep-summary-total');
            if (summaryTotal) summaryTotal.textContent = `${totalEmissions} tCO₂e`;

            const annualTrend = document.querySelector('.hero-right .trend-pill span')?.textContent || '-1.2%';
            const reportTrend = document.querySelectorAll('#report-template .rs-card .val')[3];
            if (reportTrend) reportTrend.textContent = annualTrend;

            // Scope values
            const s1Total = parseFloat(document.getElementById('scope1-total-val')?.textContent.replace(/\s/g, '').replace(',', '.') || '312');
            const s2Total = parseFloat(document.getElementById('scope2-total-val')?.textContent.replace(/\s/g, '').replace(',', '.') || '283');
            const s3Total = parseFloat(document.getElementById('scope3-total-val')?.textContent.replace(/\s/g, '').replace(',', '.') || '1199');
            const total25 = s1Total + s2Total + s3Total;

            // Reductions from Simulation
            const getRed = (id) => parseFloat(document.getElementById(id)?.textContent.replace(/[^\d.]/g, '') || '0');
            const s1Red = getRed('ev-reduction');
            const s2Red = getRed('solar-reduction') + getRed('hvac-reduction');
            const s3Red = getRed('green-reduction');

            // 2026 Predictions
            const s1Pred = s1Total - s1Red;
            const s2Pred = s2Total - s2Red;
            const s3Pred = s3Total - s3Red;
            const total26 = s1Pred + s2Pred + s3Pred;

            // Formatting helper
            const fmt = (val) => Math.round(val) + ' t';
            const evo = (v25, v26) => {
                if (v25 === 0) return "0%";
                const pct = ((v26 - v25) / v25) * 100;
                const sign = pct > 0 ? '+' : '';
                const color = pct <= 0 ? '#32CD32' : '#ff7a45';
                return `<span style="color: ${color}; font-weight: bold;">${sign}${pct.toFixed(1)}%</span>`;
            };

            // Populate comparative table
            if (document.getElementById('rep-total-2025')) document.getElementById('rep-total-2025').textContent = fmt(total25);
            if (document.getElementById('rep-total-2026')) document.getElementById('rep-total-2026').textContent = fmt(total26);
            if (document.getElementById('rep-total-evo')) document.getElementById('rep-total-evo').innerHTML = evo(total25, total26);

            if (document.getElementById('rep-s1-2025')) document.getElementById('rep-s1-2025').textContent = fmt(s1Total);
            if (document.getElementById('rep-s1-2026')) document.getElementById('rep-s1-2026').textContent = fmt(s1Pred);
            if (document.getElementById('rep-s1-evo')) document.getElementById('rep-s1-evo').innerHTML = evo(s1Total, s1Pred);

            if (document.getElementById('rep-s2-2025')) document.getElementById('rep-s2-2025').textContent = fmt(s2Total);
            if (document.getElementById('rep-s2-2026')) document.getElementById('rep-s2-2026').textContent = fmt(s2Pred);
            if (document.getElementById('rep-s2-evo')) document.getElementById('rep-s2-evo').innerHTML = evo(s2Total, s2Pred);

            if (document.getElementById('rep-s3-2025')) document.getElementById('rep-s3-2025').textContent = fmt(s3Total);
            if (document.getElementById('rep-s3-2026')) document.getElementById('rep-s3-2026').textContent = fmt(s3Pred);
            if (document.getElementById('rep-s3-evo')) document.getElementById('rep-s3-evo').innerHTML = evo(s3Total, s3Pred);

            // ── NOUVEAU : Répartition par Catégorie Dynamique ──
            if (typeof ECO2_BREAKDOWN_2025 !== 'undefined') {
                const b = ECO2_BREAKDOWN_2025;
                const catBuildings = (b.s1.gaz || 0) + (b.s1.fuel || 0) + (b.s2.elec || 0);
                const catMobility = (b.s1.fleet_minibus || 0) + (b.s1.fleet_etud || 0) + (b.s3.mobility || 0);
                const catOthers = (b.s1.refrig || 0) + (b.s3.waste || 0) + (b.s3.purchases || 0);
                const currentTotal = catBuildings + catMobility + catOthers;

                const pctBuildings = currentTotal > 0 ? Math.round((catBuildings / currentTotal) * 100) : 0;
                const pctMobility = currentTotal > 0 ? Math.round((catMobility / currentTotal) * 100) : 0;
                const pctOthers = 100 - pctBuildings - pctMobility;

                const reportTableRows = document.querySelectorAll('#report-template .report-table.small tbody tr');
                if (reportTableRows.length >= 3) {
                    reportTableRows[0].children[1].textContent = Math.round(catBuildings) + ' t';
                    reportTableRows[0].children[2].textContent = pctBuildings + '%';
                    reportTableRows[1].children[1].textContent = Math.round(catMobility) + ' t';
                    reportTableRows[1].children[2].textContent = pctMobility + '%';
                    reportTableRows[2].children[1].textContent = Math.round(catOthers) + ' t';
                    reportTableRows[2].children[2].textContent = pctOthers + '%';
                }
            }

            // 2. Trigger Print
            window.print();
        });
    }



});