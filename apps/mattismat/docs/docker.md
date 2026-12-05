# Running MattisMat in Docker

Status: the files are ready but **the image has not been built or run yet**.

## 1. Install Docker

Follow [Install Docker Engine on Ubuntu](https://docs.docker.com/engine/install/ubuntu/) (26.04 LTS is supported). At the time of writing:

```bash
sudo apt update
sudo apt install ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

sudo tee /etc/apt/sources.list.d/docker.sources <<REPO
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
REPO

sudo apt update
sudo apt install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo docker run hello-world
```

## 2. Configure

```bash
cd ~/homelab-optiplex-5090
git pull
cd apps/mattismat
cp .env.example .env
id            # put your uid and gid in .env
nano .env     # check MATTISMAT_DATA points at your data folder
ls ~/mattismat/data
```

On a server with no data yet, create the folder first with `mkdir -p ~/mattismat/data`.

## 3. Switch over

```bash
cp -a ~/mattismat/data ~/mattismat-data-before-docker
sudo docker compose build
sudo systemctl disable --now mattismat
sudo docker compose up -d
sudo docker compose ps
curl -si http://127.0.0.1:8080/api/data | head -n 1   # 401 means running
```

Tailscale Serve already points at port 8080, so the address stays the same.

## Managing accounts in Docker

```bash
cd ~/homelab-optiplex-5090/apps/mattismat
sudo docker compose exec mattismat python3 manage_users.py list
sudo docker compose exec mattismat python3 manage_users.py add kari
```

## Updating afterwards

```bash
cd ~/homelab-optiplex-5090 && git pull
cd apps/mattismat && sudo docker compose up -d --build
```

## Going back to systemd

```bash
sudo docker compose down
sudo systemctl enable --now mattismat
```

Both setups use the same data folder. Never run both at once.
