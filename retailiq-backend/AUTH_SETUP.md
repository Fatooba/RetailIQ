# Local sign-in setup

Start the backend from retailiq-backend using the project environment:

    ..\.venv\Scripts\python.exe main.py

Start the frontend from my-retail:

    npm run dev

Visit http://localhost:5173/login. The API must be running on port 5000. To use another API address, configure VITE_API_BASE_URL in my-retail/.env.local and restart Vite. This setting controls authentication requests.

GET /api/health checks that the API is running. GET /api/ready checks MongoDB and returns 503 with a safe error message if the database is unavailable. MongoDB initialization is deferred so a DNS outage does not prevent the API from starting.

If the page reports that the database is unavailable, verify MONGO_URI in retailiq-backend/.env, that the Atlas cluster still exists and is active, DNS resolution of its SRV record, and the Atlas network access list. Do not publish database credentials.

Email/password login and password reset use Firebase Authentication. Enable the Email/Password provider in Firebase to use them; Google sign-in remains available through the Google provider. Only a successful backend token exchange saves the RetailIQ session.

Vite development and preview responses use Cross-Origin-Opener-Policy: same-origin-allow-popups. A production frontend host must serve that header too. Google-controlled popup pages may still emit report-only warnings; API network failures and HTTP responses determine whether RetailIQ sign-in completes.
