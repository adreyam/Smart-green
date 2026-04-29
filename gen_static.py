import openpyxl
import json
import os

def excel_to_static_js():
    # Paths relative to the project root
    PRIMARY_XLSX = 'model/co2_dataset_final_updated.xlsx'
    REAL_DATA_XLSX = 'model/real_data.xlsx'
    PRED_XLSX = 'model/regression_results.xlsx'
    OUTPUT_JS = 'static_data.js'

    # 1. Load primary dataset
    primary_wb = openpyxl.load_workbook(PRIMARY_XLSX, data_only=True)
    primary_sheet = primary_wb.active
    
    rows = list(primary_sheet.values)
    headers = rows[0]
    data_rows = rows[1:]
    idx = {h: i for i, h in enumerate(headers)}
    
    # 2. Scope 2 Hardcoded (Matches user screenshot perfectly)
    scope2_kgco2e_2025 = [
        22034.5932,
        27901.69106,
        31217.8885,
        8764.845,
        9302.16,
        9986.94,
        15401.335,
        9264.305,
        20603.29,
        14984.93,
        11153.665,
        14726.78094
    ]

    # Load real_data for kWh values
    real_wb = openpyxl.load_workbook(REAL_DATA_XLSX, data_only=True)
    real_sheet = real_wb.active
    r_rows = list(real_sheet.values)
    r_headers = r_rows[0]
    r_data_rows = r_rows[1:]
    r_idx = {h: i for i, h in enumerate(r_headers)}

    def get_real_kwh_2025():
        series = [0] * 12
        month_map = {
            "Jan": 0, "Fév": 1, "Fv": 1, "Mar": 2, "Avr": 3, "Mai": 4, "Juin": 5,
            "Juil": 6, "Aoû": 7, "Ao": 7, "Sep": 8, "Oct": 9, "Nov": 10, "Déc": 11, "Dc": 11
        }
        for row in r_data_rows:
            if row[r_idx['annee']] == 2025:
                m_name = str(row[r_idx['mois']])
                m_idx = -1
                for k, v in month_map.items():
                    if k in m_name:
                        m_idx = v
                        break
                
                if 0 <= m_idx <= 11:
                    val = row[r_idx['cons_elec(kwh)']]
                    series[m_idx] = float(val) if val is not None else 0
        return series

    def get_series(year, col_name):
        series = [0] * 12
        for row in data_rows:
            yr_val = row[idx['Année']] if 'Année' in idx else row[idx['Année'.encode().decode()]]
            if yr_val == year:
                m_name = str(row[idx['Mois']])
                m_idx = -1
                if "Jan" in m_name: m_idx = 0
                elif "Fév" in m_name or "Fv" in m_name: m_idx = 1
                elif "Mar" in m_name: m_idx = 2
                elif "Avr" in m_name: m_idx = 3
                elif "Mai" in m_name: m_idx = 4
                elif "Juin" in m_name: m_idx = 5
                elif "Juil" in m_name: m_idx = 6
                elif "Aoû" in m_name or "Ao" in m_name: m_idx = 7
                elif "Sep" in m_name: m_idx = 8
                elif "Oct" in m_name: m_idx = 9
                elif "Nov" in m_name: m_idx = 10
                elif "Déc" in m_name or "Dc" in m_name: m_idx = 11
                if m_idx != -1:
                    val = row[idx[col_name]]
                    if val is None: val = 0
                    if "kgCO2e" in col_name:
                        series[m_idx] = round(val / 1000, 2)
                    else:
                        series[m_idx] = round(val, 2)
        return series

    # 3. Build Static Data Object
    static_data = {
        "2024": {
             "total": get_series(2024, 'Total_Emissions_kgCO2e'),
             "pred": [0]*12
        },
        "2025": {
            "total": get_series(2025, 'Total_Emissions_kgCO2e'),
            "scope1": get_series(2025, 'Emissions_Scope1_kgCO2e'),
            "scope2": [round(val / 1000, 2) for val in scope2_kgco2e_2025],
            "elec_kwh": get_real_kwh_2025(),
            "scope3": get_series(2025, 'Emissions_Scope3_kgCO2e'),
            "gas": get_series(2025, 'S1_Gaz_m3'),
            "pred": [0]*12
        },
        "2026": {
             "total": [0]*12,
             "pred": [0]*12
        },
        "2027": {
             "total": [0]*12,
             "pred": [0]*12
        }
    }
    
    # 4. Load Predictions
    if os.path.exists(PRED_XLSX):
        wb_pred = openpyxl.load_workbook(PRED_XLSX, data_only=True)
        sheet_pred = wb_pred['Predictions']
        p_rows = list(sheet_pred.values)
        p_headers = p_rows[0]
        p_data = p_rows[1:]
        p_idx = {h: i for i, h in enumerate(p_headers)}
        
        def get_pred_series(year):
            series = [0] * 12
            yr_col = [h for h in p_headers if 'Ann' in h][0]
            for row in p_data:
                if row[p_idx[yr_col]] == year:
                    m_name = str(row[p_idx['Mois']])
                    m_idx = -1
                    if "Jan" in m_name: m_idx = 0
                    elif "Fév" in m_name or "Fv" in m_name: m_idx = 1
                    elif "Mar" in m_name: m_idx = 2
                    elif "Avr" in m_name: m_idx = 3
                    elif "Mai" in m_name: m_idx = 4
                    elif "Juin" in m_name: m_idx = 5
                    elif "Juil" in m_name: m_idx = 6
                    elif "Aoû" in m_name or "Ao" in m_name: m_idx = 7
                    elif "Sep" in m_name: m_idx = 8
                    elif "Oct" in m_name: m_idx = 9
                    elif "Nov" in m_name: m_idx = 10
                    elif "Déc" in m_name or "Dc" in m_name: m_idx = 11
                    if m_idx != -1:
                        val = row[p_idx['Pred_OLS']]
                        if val is not None:
                            series[m_idx] = round(val / 1000, 2)
            return series

        for yr in ["2024", "2025", "2026", "2027"]:
            static_data[yr]["pred"] = get_pred_series(int(yr))

    # 5. Consistency Fixes for 2025
    s1_2025 = sum(static_data["2025"]["scope1"])
    s2_2025 = sum(static_data["2025"]["scope2"])
    s3_2025 = sum(static_data["2025"]["scope3"])
    total_2025 = s1_2025 + s2_2025 + s3_2025
    static_data["2025"]["total"] = [round(s1 + s2 + s3, 2) for s1, s2, s3 in zip(static_data["2025"]["scope1"], static_data["2025"]["scope2"], static_data["2025"]["scope3"])]

    # 6. Breakdown Data
    def sum_col_year(year, col_name):
        return sum([row[idx[col_name]] for row in data_rows if row[idx['Année']] == year and row[idx[col_name]] is not None])

    s3_car = round(sum_col_year(2025, 'S3_VoitureIndiv_pkm') * 0.21 * 0.6 / 1000, 1)
    s3_louage = round(sum_col_year(2025, 'S3_Louage_pkm') * 0.08 * 0.6 / 1000, 1)
    s3_bus = round(sum_col_year(2025, 'S3_Bus_pkm') * 0.05 * 0.6 / 1000, 1)
    s3_moto = round(sum_col_year(2025, 'S3_Moto_pkm') * 0.11 * 0.6 / 1000, 1)
    s3_covoit = round(sum_col_year(2025, 'S3_Covoiturage_pkm') * 0.07 * 0.6 / 1000, 1)
    s3_mobility = round(s3_car + s3_louage + s3_bus + s3_moto + s3_covoit, 1)

    breakdown = {
        "s1": {
            "gaz": round(sum_col_year(2025, 'S1_Gaz_m3') * 2.04 / 1000, 1),
            "fuel": round((sum_col_year(2025, 'S1_GroupeElectrogene_L') + sum_col_year(2025, 'S1_Bruleur_L')) * 2.68 / 1000, 1),
            "refrig": round(sum_col_year(2025, 'S1_ClimSplit_kWh') * 0.1 / 1000, 1),
            "fleet_minibus": round(sum_col_year(2025, 'S1_Minibus_km') * 0.18 / 1000, 1),
            "fleet_etud": round(sum_col_year(2025, 'S1_VehiculeEtud_km') * 0.18 / 1000, 1)
        },
        "s2": {
            "elec": round(s2_2025, 1),
            "kwh": round(sum(static_data["2025"]["elec_kwh"]), 0)
        },
        "s3": {
            "car": s3_car,
            "louage": s3_louage,
            "bus": s3_bus,
            "moto": s3_moto,
            "covoit": s3_covoit,
            "mobility": s3_mobility,
            "waste": 15,
            "purchases": 34
        }
    }

    # 7. Write to File
    js_content = f"const ECO2_STATIC_DATA = {json.dumps(static_data, indent=2)};\n"
    js_content += f"const ECO2_SUMMARY_2025 = {{ total: {total_2025:.2f}, s1: {s1_2025:.2f}, s2: {s2_2025:.2f}, s3: {s3_2025:.2f} }};\n"
    js_content += f"const ECO2_BREAKDOWN_2025 = {json.dumps(breakdown, indent=2)};\n"
    js_content += f"const ECO2_POPULATION = {{ teachers: 150, students: 1270, admin: 65, total: 1485 }};\n"

    with open(OUTPUT_JS, 'w', encoding='utf-8') as f:
        f.write(js_content)
    print(f"Successfully updated {OUTPUT_JS}")

if __name__ == "__main__":
    excel_to_static_js()
