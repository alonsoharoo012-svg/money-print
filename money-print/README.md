# Money Print

Mini-app para creadores conectada al motor real (`bot/`). Modo Libre, Monetización (YPP) y Money Print con entregas en vivo desde `bot/bot.db`.

## Requisitos

- Windows, Node 22.5+
- Motor: ejecuta `powershell -ExecutionPolicy Bypass -File .\arreglar.ps1` una vez (instala dependencias del bot) y `.\warp.ps1` si no usas proxies propios.

## Desarrollo

```bash
npm install
npm run dev
```

El dev server monta las rutas `/api/run`, `/api/status` y `/api/stop` sobre el motor.

## Producción

```bash
npm run build
npm start
```

Abre http://127.0.0.1:43123. `server.mjs` sirve `dist/` y la API. El bot se lanza con `cwd` en la raíz: necesita `bot/proxies.txt` con proxies o WARP activo (aviso en la tarjeta si faltan).
