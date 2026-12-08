# Little House

A small, self-hosted chores board for Ciaran and Mary. It uses FastAPI, plain HTML/CSS/JavaScript, Python's `tzdata` package for reliable timezone support, and one local JSON file. There is no login and no database.

## Run on a Raspberry Pi

Install Docker Engine and the Docker Compose plugin on the Pi, then copy this folder to it. From the project folder:

```sh
docker compose up -d --build
```

Open `http://<raspberry-pi-ip>:8000` on a device connected to your home network. To find the Pi's address, run `hostname -I` on it.

Useful commands:

```sh
docker compose logs -f       # view logs
docker compose down          # stop the app
docker compose up -d --build # start it again or rebuild after an update
```

The container restarts automatically after a reboot. The `data/` folder is mounted into the container, so `data/chores.json` survives rebuilds and restarts. Back up that file periodically. To update the app, copy the new source files to the Pi and run `docker compose up -d --build` again; keep the existing `data/` directory.

## Run without Docker

Python 3.11 or newer is required. From the project folder:

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
TZ=Europe/Dublin DATA_DIR=./data uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Use the Pi's local IP address and port `8000` from another device. Stop the server with `Ctrl+C`.

## Users and weekly board

Choose Ciaran or Mary in the top right. The choice is saved in that browser. Each person's dashboard highlights their assigned chores and their own cooking total. The weekly board shows both people's assignments; change an assignment or give an unassigned chore an owner there. Chores can be completed from today's list or the week board. Completion records include the household-local timestamp and remain in past weeks. Weeks begin on Monday, and past weeks are read-only.

The default household timezone is `Europe/Dublin`. For Docker, change `TZ` in the `.env` file (create one beside `compose.yaml`) or edit the `TZ` value in `compose.yaml`. For a direct run, set the `TZ` environment variable before starting the server.

## Change the schedule

Edit `config/schedule.json` to adjust the chore catalogue, weekly frequency labels, scheduled weekdays, and default weekday assignments. Use lowercase weekday names (`monday` through `sunday`) and either `CIARAN`, `MARY`, or omit the assignment to leave a task unassigned. Cooking is configured as three weekly days per person, independently counted from each person's completions.

The schedule is copied into JSON tasks when a new week is first opened. Changes to the config apply to future weeks; the current week's assignments can be changed in the board. Existing weeks retain their task and completion history. When running with Docker, the config folder is mounted read-only and can be edited on the host without rebuilding.

## Data

`data/chores.json` is the source of truth for generated weekly tasks, assignments, completion status, and timestamps. Updates are written to a temporary file and atomically moved into place. Keep this folder when updating the application and include it in backups.
