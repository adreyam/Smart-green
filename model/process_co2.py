import pandas as pd

# Read the Excel file with correct header row (default)
df = pd.read_excel("co2_dataset_final.xlsx")

print("Columns:", df.columns.tolist())
print("\nShape:", df.shape)
# 'Bâtiment' was aggregated out previously
# if 'Bâtiment' in df.columns:
#     print("\nUnique buildings:", df['Bâtiment'].unique())
print("\nSample data:")
print(df[['Année', 'Mois']].head(10).to_string())

# Get numeric columns (excluding building, year, month)
exclude_cols = ['Année', 'Mois']
numeric_cols = [col for col in df.columns if col not in exclude_cols]
print(f"\nNumeric columns to sum: {len(numeric_cols)} columns")

# Group by year and month, sum numeric columns (combines Bâtiment A and B)
df_summed = df.groupby(['Année', 'Mois'], as_index=False)[numeric_cols].sum()

print(f"\nOriginal data shape: {df.shape}")
print(f"Summed data shape: {df_summed.shape}")
print(f"\nFirst 10 rows of summed data:")
print(df_summed[['Année', 'Mois', 'Total_Emissions_kgCO2e']].head(10).to_string())

# Save to new Excel file
output_file = "co2_dataset_summed.xlsx"
df_summed.to_excel(output_file, index=False)
print(f"\nSaved summed data (without Bâtiment column) to: {output_file}")
