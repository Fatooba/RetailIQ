import pandas as pd

ALLOWED_EXTENSIONS = {"csv", "xlsx", "xls"}

def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS

def _read_csv(file_obj):
    """
    Try multiple encodings in order.
    Windows-saved CSVs are often Latin-1 / Windows-1252 (cp1252).
    The 0xa0 byte (non-breaking space) is the classic tell.
    """
    encodings = ["utf-8", "utf-8-sig", "cp1252", "latin-1", "iso-8859-1"]
    data = file_obj.read()
    for enc in encodings:
        try:
            import io
            return pd.read_csv(io.BytesIO(data), encoding=enc)
        except (UnicodeDecodeError, Exception):
            continue
    # Final fallback: replace undecodeable bytes
    import io
    return pd.read_csv(io.BytesIO(data), encoding="utf-8", errors="replace")

def parse_file(file_obj, filename):
    ext = filename.rsplit(".", 1)[1].lower()

    if ext == "csv":
        df = _read_csv(file_obj)
    elif ext == "xlsx":
        df = pd.read_excel(file_obj, engine="openpyxl")
    elif ext == "xls":
        df = pd.read_excel(file_obj, engine="xlrd")
    else:
        raise ValueError(f"Unsupported file type: {ext}")

    # Build preview — replace NaN with string "NULL" so JSON serializes cleanly
    preview = df.head(10).fillna("NULL").to_dict(orient="records")

    return {
        "dataframe": df,
        "rows":      len(df),
        "cols":      len(df.columns),
        "columns":   list(df.columns),
        "dtypes":    df.dtypes.astype(str).to_dict(),
        "preview":   preview,
    }