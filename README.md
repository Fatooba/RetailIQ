# RetailIQ — Retail Analytics & Sales Forecasting Platform

Full-stack retail analytics and sales forecasting web application built with **React**, **Vite**, **Flask**, **MongoDB**, and **Firebase**. Upload CSV or Excel retail datasets, automatically clean missing values and duplicates, explore interactive dashboards, and generate ML-powered monthly sales forecasts.

---

## Features

- **Authentication & Security:** Sign-up, login, and protected routes powered by Firebase Authentication and JWT verification.
- **Dataset Upload & Management:** Drag-and-drop CSV/Excel uploads (up to 50 MB) with persistent dataset listing and dark-theme deletion confirmation modal.
- **Automated Data Cleaning:** Global workspace preferences (`autoCleanOnUpload`, `nullStrategy`, `dropDuplicates`, `defaultForecastMonths`) persisted in `localStorage` and wired across the entire pipeline.
- **Interactive Analytics:** Visual KPI dashboards and trend charts built with Recharts.
- **Sales Forecasting:** Multi-month time-series forecasting with historical comparison.
- **Production-Ready API:** Dynamic CORS origins (`FRONTEND_URL`), 50 MB payload protection with explicit `413` JSON responses, MongoDB compound indexes, health/readiness probes, and Gunicorn configuration.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, Vite, Tailwind CSS, Recharts, Lucide Icons, Firebase Client SDK |
| **Backend** | Python, Flask, Flask-CORS, Gunicorn, PyMongo, Pandas, NumPy, OpenPyXL, xlrd, Firebase Admin SDK, PyJWT |
| **Database** | MongoDB (Atlas or local) with compound indexes on `datasets`, `raw_data`, and `cleaned_data` |

---

## Project Structure

```text
RetailIQ-2/
├── my-retail/                  # React + Vite frontend
│   ├── public/
│   ├── src/
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vercel.json             # SPA rewrite rules (for Vercel)
│   └── vite.config.js
├── retailiq-backend/           # Flask + MongoDB backend API
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── tests/
│   ├── AUTH_SETUP.md           # Authentication setup guide
│   ├── FORECASTING.md          # Forecasting documentation
│   ├── config.py               # MongoDB connection & index initialization
│   ├── main.py                 # App entry point, CORS, error handlers, health checks
│   └── requirements.txt        # Python dependencies (including gunicorn)
└── README.md                   # Project overview (this file)