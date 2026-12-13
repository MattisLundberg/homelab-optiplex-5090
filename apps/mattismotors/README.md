# MattisMotors

A self-hosted showcase of my favourite cars, with photos and specs. It runs in Docker and, set up as below, is reachable only inside the tailnet.

## Features

- **Showroom**: a photo grid with a filter per make and a search box.
- **The Index**: every car on one page, by make, A to Z.
- A page per car with up to four photos and its years, engine, power and drivetrain. The arrow keys move between cars.
- Photos are downloaded from [Wikimedia Commons](https://commons.wikimedia.org/) in the background, with author and licence shown. Your own photos replace them.
- Works on phones.

## Setup

Commands run **on the server**. Docker is already installed there, see [operating system](../../infrastructure/operating-system.md).

### 1. Get the files and make the photo folder

```bash
cd ~/homelab-optiplex-5090
git pull
mkdir -p ~/mattismotors/photos
cd apps/mattismotors
cp .env.example .env
id                           # note uid and gid
nano .env                    # replace <user>, check uid and gid, add your email
```

Make the folder before starting the container. Otherwise Docker creates it owned by root and no photos can be saved.

### 2. Start it

```bash
sudo docker compose up -d --build
sudo docker compose ps       # STATUS should say Up
sudo tailscale serve --bg --https=8444 http://127.0.0.1:8090
tailscale serve status
```

Open the address ending in `:8444` from `tailscale serve status`. Photos arrive over the first 15 to 30 minutes (an estimate); reload the page to see more.

## Running it

Settings, photos, the car list, updating, public access and troubleshooting are in [docs/operations.md](docs/operations.md). How the app is built is in [docs/architecture.md](docs/architecture.md).
