import pandas as pd
import json
import sys

def analyze_excel(file_path):
    try:
        df = pd.read_excel(file_path)
        
        info = {
            "columns": list(df.columns),
            "num_rows": len(df),
            "years": df['Année'].unique().tolist() if 'Année' in df.columns else [],
            "months": df['Mois'].unique().tolist() if 'Mois' in df.columns else [],
            "total_emissions_sum": float(df['Total_Emissions_kgCO2e'].sum()) if 'Total_Emissions_kgCO2e' in df.columns else None,
            "sample_head": df.head(2).to_dict(orient='records')
        }
        
        # Calculate some key sums if columns exist
        if 'Emissions_Scope1_kgCO2e' in df.columns:
            info["scope1_sum"] = float(df['Emissions_Scope1_kgCO2e'].sum())
        if 'Emissions_Scope2_kgCO2e' in df.columns:
            info["scope2_sum"] = float(df['Emissions_Scope2_kgCO2e'].sum())
        if 'Emissions_Scope3_kgCO2e' in df.columns:
            info["scope3_sum"] = float(df['Emissions_Scope3_kgCO2e'].sum())
            
        return info
    except Exception as e:
        return {"error": str(e)}

file1 = 'a:/XAMPP/htdocs/smart-green-ensit/data_set.xlsx'
file2 = 'a:/XAMPP/htdocs/smart-green-ensit/co2_dataset_final_updated.xlsx'

print("=== Analyzing data_set.xlsx ===")
res1 = analyze_excel(file1)
print(json.dumps(res1, indent=2, ensure_ascii=False))

print("\n=== Analyzing co2_dataset_final_updated.xlsx ===")
res2 = analyze_excel(file2)
print(json.dumps(res2, indent=2, ensure_ascii=False))

