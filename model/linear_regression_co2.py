"""
╔══════════════════════════════════════════════════════════════════════╗
║   CO₂ ENSIT — Advanced Ensemble Forecasting Model                   ║
║   Dataset : co2_dataset_final_updated.xlsx + real_data.xlsx         ║
║   Models  : GradientBoosting + RandomForest + Ridge → Ensemble      ║
║   Strategy: Full-feature historical fit + seasonal feature          ║
║             projection for future months                            ║
╚══════════════════════════════════════════════════════════════════════╝
"""
import os, sys, warnings
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.model_selection import cross_val_score, KFold
from sklearn.metrics import r2_score, mean_absolute_error

warnings.filterwarnings("ignore")
sys.stdout.reconfigure(encoding="utf-8")

OUT_DIR = os.path.dirname(os.path.abspath(__file__))

# ════════════════════════════════════════════════════════════
# 1. LOAD DATA
# ════════════════════════════════════════════════════════════
df = pd.read_excel(os.path.join(OUT_DIR, "co2_dataset_final_updated.xlsx"))

MONTH_ORDER = ["Janvier","Février","Mars","Avril","Mai","Juin",
               "Juillet","Août","Septembre","Octobre","Novembre","Décembre"]

df["Mois_num"] = df["Mois"].apply(lambda m: MONTH_ORDER.index(m) + 1 if m in MONTH_ORDER else np.nan)
yr_min = df["Année"].min()
df["Time_index"] = (df["Année"] - yr_min) * 12 + df["Mois_num"]
df = df.dropna(subset=["Mois_num"])

TARGET = "Total_Emissions_kgCO2e"
FEATURE_COLS = [
    "S1_Gaz_m3", "S1_GroupeElectrogene_L", "S1_Bruleur_L",
    "S1_Minibus_km", "S1_VehiculeEtud_km", "S1_ClimSplit_kWh",
    "S2_Eclairage_kWh", "S2_ClimElec_kWh", "S2_Informatique_kWh",
    "S2_LaboEquip_kWh", "S2_EclairageExt_kWh", "S2_Pompe_kWh",
    "S2_Photocopie_kWh", "S2_Projecteur_kWh",
    "S3_VoitureIndiv_pkm", "S3_Louage_pkm", "S3_Bus_pkm",
    "S3_Moto_pkm", "S3_Covoiturage_pkm"
]
# Temporal features for seasonal context
TEMPORAL_COLS = ["Time_index",
                 "sin_month", "cos_month", "sin2_month", "cos2_month"]

df["sin_month"]  = np.sin(2 * np.pi * df["Mois_num"] / 12)
df["cos_month"]  = np.cos(2 * np.pi * df["Mois_num"] / 12)
df["sin2_month"] = np.sin(4 * np.pi * df["Mois_num"] / 12)
df["cos2_month"] = np.cos(4 * np.pi * df["Mois_num"] / 12)

ALL_FEATURES = FEATURE_COLS + TEMPORAL_COLS

X = df[ALL_FEATURES].values
y = df[TARGET].values
time_idx = df["Time_index"].values
months    = df["Mois_num"].values
years     = df["Année"].values
months_str = df["Mois"].values

print("=" * 65)
print("  CO₂ ENSIT — ADVANCED ENSEMBLE FORECASTING")
print("=" * 65)
print(f"  Training samples : {len(y)}")
print(f"  Features         : {len(ALL_FEATURES)} ({len(FEATURE_COLS)} consumption + {len(TEMPORAL_COLS)} temporal)")

# ════════════════════════════════════════════════════════════
# 2. TRAIN MODELS
# ════════════════════════════════════════════════════════════
gb = GradientBoostingRegressor(
    n_estimators=400, max_depth=4,
    learning_rate=0.05, subsample=0.8,
    min_samples_leaf=1, random_state=42
)
rf = RandomForestRegressor(
    n_estimators=300, max_depth=None,
    min_samples_leaf=1, random_state=42
)
ridge_pipe = Pipeline([
    ("sc", StandardScaler()),
    ("m", Ridge(alpha=0.5))
])

print("\n  Training models...")
gb.fit(X, y)
rf.fit(X, y)
ridge_pipe.fit(X, y)

# Ensemble (weighted: GB 50%, RF 35%, Ridge 15%)
def ensemble_predict(X_in):
    return 0.50 * gb.predict(X_in) + 0.35 * rf.predict(X_in) + 0.15 * ridge_pipe.predict(X_in)

y_pred_hist = ensemble_predict(X)

# Cross-validation score (honest estimate on small dataset)
kf = KFold(n_splits=5, shuffle=True, random_state=42)
cv_scores = cross_val_score(gb, X, y, cv=kf, scoring='r2')

print(f"\n  === Model Performance ===")
print(f"  Train R²         : {r2_score(y, y_pred_hist):.4f}")
print(f"  CV R² (5-fold)   : {cv_scores.mean():.4f} ± {cv_scores.std():.4f}")
print(f"  Train MAE        : {mean_absolute_error(y, y_pred_hist):,.0f} kgCO₂e")

# ════════════════════════════════════════════════════════════
# 3. SEASONAL FEATURE PROJECTION FOR FUTURE MONTHS
# ════════════════════════════════════════════════════════════
# For each future month, we estimate feature values by:
# - Taking the average of that month's values in the latest year (2025)
# - Applying a small efficiency trend (-1%/year for energy, flat for mobility)
print("\n  Projecting future feature values (seasonal averages)...")

seasonal_means = {}
for m in range(1, 13):
    rows = df[df["Mois_num"] == m]
    seasonal_means[m] = rows[FEATURE_COLS].mean()

# Trend: for energy cols, -1% per year; mobility flat
ENERGY_COLS = [c for c in FEATURE_COLS if c.startswith(("S1_", "S2_"))]
MOBILITY_COLS = [c for c in FEATURE_COLS if c.startswith("S3_")]

def project_features(month_num, years_ahead, efficiency_rate=0.01):
    base = seasonal_means[month_num].copy()
    for c in ENERGY_COLS:
        base[c] = base[c] * ((1 - efficiency_rate) ** years_ahead)
    # mobility stays flat (no major mode shift assumed)
    return base.values

# ════════════════════════════════════════════════════════════
# 4. GENERATE FUTURE PREDICTIONS (Apr 2026 → Dec 2027)
# ════════════════════════════════════════════════════════════
last_time = int(time_idx[-1])
last_month = int(months[-1])
last_year  = int(years[-1])

future_months_list  = []
future_years_list   = []
future_months_str   = []
future_time_list    = []
future_preds        = []

m_cur = last_month
y_cur = last_year
t_cur = last_time

for step in range(1, 22):  # 21 months: Apr 2026 → Dec 2027
    m_cur = m_cur % 12 + 1
    if m_cur == 1:
        y_cur += 1
    t_cur += 1
    years_ahead = y_cur - last_year

    temporal = np.array([
        t_cur,
        np.sin(2 * np.pi * m_cur / 12),
        np.cos(2 * np.pi * m_cur / 12),
        np.sin(4 * np.pi * m_cur / 12),
        np.cos(4 * np.pi * m_cur / 12),
    ])
    feat_vals = project_features(m_cur, years_ahead, efficiency_rate=0.01)
    X_fut = np.concatenate([feat_vals, temporal]).reshape(1, -1)
    pred = ensemble_predict(X_fut)[0]

    future_months_list.append(m_cur)
    future_years_list.append(y_cur)
    future_months_str.append(MONTH_ORDER[m_cur - 1])
    future_time_list.append(t_cur)
    future_preds.append(max(pred, 0))

print(f"  Future predictions: {len(future_preds)} months generated.")

# ════════════════════════════════════════════════════════════
# 5. EXPORT TO EXCEL
# ════════════════════════════════════════════════════════════
all_years    = np.concatenate([years.astype(int), future_years_list])
all_months   = np.concatenate([months_str, future_months_str])
all_time     = np.concatenate([time_idx, future_time_list])
all_actual   = np.concatenate([y, [np.nan]*len(future_preds)])
all_pred_ols = np.concatenate([y_pred_hist, future_preds])

out_df = pd.DataFrame({
    "Année": all_years,
    "Mois": all_months,
    "Time_index": all_time,
    "Actual_Emissions": all_actual,
    "Pred_OLS": all_pred_ols
})

out_xlsx = os.path.join(OUT_DIR, "regression_results.xlsx")
out_df.to_excel(out_xlsx, sheet_name="Predictions", index=False)
print(f"\n  Results saved → {out_xlsx}")

# ════════════════════════════════════════════════════════════
# 6. VISUALISATION
# ════════════════════════════════════════════════════════════
BG, PANEL, BORDER = "#0d1117", "#161b22", "#30363d"
WHITE, BLUE, PURPLE, GREEN, ORANGE = "#e6edf3","#58a6ff","#bc8cff","#3fb950","#f0883e"

plt.rcParams.update({
    "figure.facecolor": BG, "axes.facecolor": PANEL,
    "axes.edgecolor": BORDER, "axes.labelcolor": WHITE,
    "xtick.color": WHITE, "ytick.color": WHITE,
    "text.color": WHITE, "grid.color": BORDER,
    "grid.linestyle": "--", "grid.alpha": 0.5,
    "legend.facecolor": PANEL, "legend.edgecolor": BORDER,
})

fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(16, 11), facecolor=BG,
                                gridspec_kw={"height_ratios": [3, 1], "hspace": 0.35})

# --- Top: Full timeline ---
x_labels = [f"{m[:3]} {str(y)[-2:]}" for m, y in zip(all_months, all_years)]
ax1.plot(all_time, all_actual/1000, color=BLUE, lw=2.5, marker="o", ms=5,
         label="Historique Réel", zorder=5)
ax1.plot(time_idx, y_pred_hist/1000, color=GREEN, lw=1.5, ls="--", alpha=0.7,
         label="Modèle (Ensemble) — Historique", zorder=4)
ax1.plot(future_time_list, np.array(future_preds)/1000, color=PURPLE,
         lw=2.5, marker="^", ms=6, ls="--", label="Prédiction 2026-2027", zorder=6)
ax1.axvspan(last_time, future_time_list[-1], alpha=0.08, color=PURPLE)
ax1.axvline(x=last_time, color=BORDER, lw=1, ls=":")
ax1.set_xticks(all_time[::2])
ax1.set_xticklabels(x_labels[::2], rotation=45, ha="right", fontsize=8.5)
ax1.set_ylabel("Émissions (tCO₂e)", fontsize=11)
ax1.set_title(f"Prévision des Émissions CO₂  |  Train R²={r2_score(y, y_pred_hist):.4f}  |  CV R²={cv_scores.mean():.4f}",
              fontsize=13, fontweight="bold", pad=14)
ax1.legend(framealpha=0.3, fontsize=10)
ax1.grid(True)
ax1.text(last_time + 0.4, ax1.get_ylim()[0] + 5, "⬅ Réel  |  Prédit ➜",
         color="#8b949e", fontsize=9, style="italic")

# --- Bottom: Residuals ---
residuals = (y - y_pred_hist) / 1000
ax2.bar(time_idx, residuals, color=[ORANGE if r > 0 else GREEN for r in residuals], alpha=0.75)
ax2.axhline(0, color=BORDER, lw=1)
ax2.set_xticks(time_idx[::2])
ax2.set_xticklabels([f"{m[:3]} {str(yr)[-2:]}" for m, yr in zip(months_str, years)][::2],
                     rotation=45, ha="right", fontsize=8)
ax2.set_ylabel("Résidus (tCO₂e)", fontsize=10)
ax2.set_title("Résidus du Modèle (Réel - Prédit)", fontsize=10)
ax2.grid(True, axis="y")

p1 = os.path.join(OUT_DIR, "lr_dashboard.png")
fig.savefig(p1, dpi=150, bbox_inches="tight", facecolor=BG)
plt.close(fig)

# Feature importance
fig2, ax = plt.subplots(figsize=(12, 6), facecolor=BG)
importances = gb.feature_importances_
feat_names = ALL_FEATURES
sorted_idx = np.argsort(importances)[::-1]
ax.bar(range(len(feat_names)), importances[sorted_idx], color=BLUE, alpha=0.8)
ax.set_xticks(range(len(feat_names)))
ax.set_xticklabels([feat_names[i] for i in sorted_idx], rotation=60, ha="right", fontsize=8)
ax.set_ylabel("Importance", fontsize=10)
ax.set_title("Feature Importance (GradientBoosting)", fontsize=12, fontweight="bold")
ax.grid(True, axis="y")
p2 = os.path.join(OUT_DIR, "feature_importance.png")
fig2.savefig(p2, dpi=120, bbox_inches="tight", facecolor=BG)
plt.close(fig2)

print(f"  Plot saved       → {p1}")
print(f"  Importance saved → {p2}")
print(f"\n✅ Advanced ensemble forecasting complete.")
