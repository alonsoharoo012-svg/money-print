Motor de sesiones.
npm i
npx playwright install chromium
cp proxies.example.txt proxies.txt
node preflight.mjs proxies.txt
node run.mjs --video ID --target 5
