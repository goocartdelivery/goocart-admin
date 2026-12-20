# Local QA startup

1. In a Backend terminal: `cd C:\Users\USER\goocart\goocart-backend\goocart-backend`
2. Install dependencies if needed: `npm ci`
3. Start the isolated API and database: `npm run qa:stack`
4. In a second terminal: `cd C:\Users\USER\goocart\goocart-admin\goocart-admin-git`
5. Start Admin with the local proxy: `$env:GOOCART_API_URL='http://127.0.0.1:3001'; npm run dev -- --hostname 127.0.0.1`
6. Open `http://127.0.0.1:3000` and use the synthetic Super Admin credentials printed by the QA stack process.
7. Stop each process with Ctrl+C. The QA stack cleans up its child process and in-memory replica set.

Checks: `npm run typecheck`, `npm test` in Backend; `npm run lint`, `npm run typecheck`, `npm test` in Admin. Backend `npm test` includes a build. Never set the QA URL to production or paste QA credentials into source files.
