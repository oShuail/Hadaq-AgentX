# The core API on Railway (one shared database for the team)

Why: everyone sees the same data, and nobody needs MySQL, XAMPP or a root password on their laptop. Each teammate
runs only the web app (or the phone app) and points it at the Railway URL.

What runs on Railway: the core API (`services/core`, built from `services/core/Dockerfile`) and a MySQL database.
The AI worker and the simulation service can be added later as more services in the same project.

## One-time setup (owner: Turki)

1. **New project** → *Deploy from GitHub repo* → `oShuail/Hadaq-AgentX`. In the new service's **Settings**:
   - *Source* → **Root Directory**: `services/core`, **Branch**: `Turki` for now (`main` once it has the Dockerfile).
   - *Config-as-code* → **Railway Config File**: `/services/core/railway.json` (Dockerfile build, health check on `/health`).
   - Rename the service to `core`.
2. **Add a database**: *+ Create* → *Database* → **MySQL**. Railway names it `MySQL`.
3. **Variables** of `core` (*Raw Editor*, paste as is; `${{...}}` are Railway references to the MySQL service):

   ```
   DB_URL=jdbc:mysql://${{MySQL.MYSQLHOST}}:${{MySQL.MYSQLPORT}}/${{MySQL.MYSQLDATABASE}}?allowPublicKeyRetrieval=true&useSSL=false
   DB_USER=${{MySQL.MYSQLUSER}}
   DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}
   CORS_ORIGINS=*
   MQTT_ENABLED=false
   AI_MODE=mock
   ```

   The image already sets `PHOTO_DIR=/data/photos`, `CAPTURE_DIR=/data/captures`, `MQTT_ENABLED=false`.
   `DEMO_SENSORS=false` etc. work as on a laptop if the built-in demo data is not wanted.
4. **Volume**: right-click `core` → *Attach volume* → mount path **`/data`**. Without it, photos and captures are
   lost on every redeploy (the database itself is kept by the MySQL service).
5. **Public URL**: `core` → *Settings* → *Networking* → **Generate Domain** (port 8080). Check
   `https://<name>.up.railway.app/health` answers `{"status":"ok"}`.

Every push to the chosen branch redeploys `core`. The first start creates the tables; `POST /api/v2/demo/reset`
empties the v2 data as on a laptop.

## Teammates: use the shared core

Web app, in `apps/web/.env.local` (git-ignored), then `npm run dev`:

```
VITE_CORE_URL=https://<name>.up.railway.app
VITE_API_URL=https://<name>.up.railway.app
```

The live channel is `wss://<name>.up.railway.app/ws/live` (the web app derives it from `VITE_CORE_URL`).
Test photo without the phone: `python tools/send_test_photo.py --core https://<name>.up.railway.app`.

Looking at the database (DataGrip): the MySQL service → *Variables* → `MYSQL_PUBLIC_URL` (host, port, user,
password of the public TCP proxy). Do not paste it anywhere public.

## Notes

- Cost: core + MySQL running all day needs the Hobby plan; stop the services after the demo.
- No MQTT broker on Railway: devices send readings over HTTP (`POST /readings`).
- `AI_MODE=remote` + `AI_URL=http://<ai-service>.railway.internal:8100` once the AI worker runs as a Railway service.
