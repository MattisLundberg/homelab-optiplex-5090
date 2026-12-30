#!/usr/bin/env python3
"""Create and manage MattisMat accounts. Run on the server, without sudo.

  manage_users.py add NAME [--adopt-existing]
  manage_users.py set-pin NAME
  manage_users.py unlock NAME
  manage_users.py remove NAME
  manage_users.py list
  manage_users.py usage
  manage_users.py shared list
  manage_users.py shared remove ID
"""
import datetime, getpass, sys, time
import auth

def ask_pin():
    pin = getpass.getpass("PIN (4 to 8 digits): ")
    if auth.pin_problem(pin):
        sys.exit(auth.pin_problem(pin))
    if getpass.getpass("Repeat PIN: ") != pin:
        sys.exit("The PINs did not match.")
    return pin

def unlock(name):
    with auth.guard():
        attempts = auth.read("attempts.json", {})
        attempts.pop(name, None)
        attempts.pop("*", None)
        auth.write(auth.DATA_DIR / "attempts.json", attempts)

def save_user(name, pin, owner):
    with auth.guard():
        auth.set_pin(auth.read("users.json", {}), name, pin, owner)
    auth.DATA_DIR.chmod(0o700)
    unlock(name)

def add(name, pin, adopt=False):
    if not auth.NAME.fullmatch(name):
        sys.exit("Names are 1 to 20 characters: a-z, 0-9, - and _.")
    if name in auth.read("users.json", {}):
        sys.exit("That user already exists. Use set-pin to change the PIN.")
    old = auth.DATA_DIR / "data.json"
    target = auth.DATA_DIR / "users" / name / "data.json"
    if adopt:
        if not old.exists():
            sys.exit(f"No existing data at {old}.")
        if target.exists():
            sys.exit(f"{target} already exists.")
        target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        target.write_bytes(old.read_bytes())
        target.chmod(0o600)
        old.rename(old.with_name("data.json.before-accounts"))
    elif target.exists():
        sys.exit(f"Old data for this name is still at {target}. Move or delete it first.")
    save_user(name, pin, adopt)

def usage_rows(days=30):
    """Who uses the app, from file dates and sessions only. Nothing in anyone's food data is read."""
    now = time.time()
    sessions = auth.read("sessions.json", {})
    rows = []
    for name in sorted(auth.read("users.json", {})):
        folder = auth.DATA_DIR / "users" / name
        data = folder / "data.json"
        # a backup-DATE.json exists for each day with a change, so the file names give the active days
        active = {f.name[7:17] for f in folder.glob("backup-????-??-??.json")} if folder.exists() else set()
        if data.exists():
            active.add(datetime.date.fromtimestamp(data.stat().st_mtime).isoformat())
        since = (datetime.date.today() - datetime.timedelta(days=days - 1)).isoformat()
        mine = [s["expires"] - auth.SESSION_SECONDS for s in sessions.values() if s["user"] == name and s["expires"] > now]
        rows.append({
            "name": name,
            "last_change": data.stat().st_mtime if data.exists() else None,
            "active_days": len([d for d in active if d >= since]),
            "devices": len(mine),
            "last_login": max(mine) if mine else None,
        })
    return rows

def show_usage():
    def when(t):
        return datetime.datetime.fromtimestamp(t).strftime("%Y-%m-%d %H:%M") if t else "-"
    print(f"{'name':<22}{'last change':<18}{'active days (30)':<18}{'devices':<9}last login")
    for r in usage_rows():
        print(f"{r['name']:<22}{when(r['last_change']):<18}{r['active_days']:<18}{r['devices']:<9}{when(r['last_login'])}")
    print("\nLast change is when a device last saved something. Opening the app without logging anything is not counted.")

def shared(args):
    """List the Shared meals, or remove one by its id."""
    if args == ["list"]:
        meals = auth.read("shared.json", {"meals": []})["meals"]
        for m in meals:
            print(f"{m['id']}  {m['at']}  {m['by']:<20}{m['name']}  ({m['kcal']} kcal)")
        print(f"{len(meals)} shared meals.")
    elif len(args) == 2 and args[0] == "remove":
        with auth.guard():
            doc = auth.read("shared.json", {"rev": 0, "meals": []})
            left = [m for m in doc["meals"] if m["id"] != args[1]]
            if len(left) == len(doc["meals"]):
                sys.exit("No shared meal with that id. See 'shared list'.")
            auth.write(auth.DATA_DIR / "shared.json", {"rev": doc["rev"] + 1, "meals": left})
        print("Removed.")
    else:
        sys.exit(__doc__)

def main(args):
    if args[:1] == ["shared"]:
        return shared(args[1:])
    users = auth.read("users.json", {})
    if args == ["list"]:
        attempts = auth.read("attempts.json", {})
        for name in sorted(users):
            fails = attempts.get(name, {}).get("fails", 0)
            print(name, "(locked)" if fails >= auth.HARD_LOCK else f"({fails} failed logins)" if fails else "")
        return
    if args == ["usage"]:
        show_usage()
        return
    if len(args) < 2:
        sys.exit(__doc__)
    command, name, flags = args[0], args[1].lower(), args[2:]
    if command == "add" and flags in ([], ["--adopt-existing"]):
        if name in users:
            sys.exit("That user already exists.")
        if not flags and (auth.DATA_DIR / "data.json").exists() and not users:
            sys.exit("There is existing food data. Add your own account first with --adopt-existing.")
        add(name, ask_pin(), bool(flags))
    elif command in ("set-pin", "unlock", "remove") and not flags:
        if name not in users:
            sys.exit("No such user.")
        if command == "set-pin":
            save_user(name, ask_pin(), users[name]["owner"])
        elif command == "unlock":
            unlock(name)
        else:
            with auth.guard():
                users = auth.read("users.json", {})
                del users[name]
                auth.write(auth.DATA_DIR / "users.json", users)
            print(f"Removed. Their food data is kept in {auth.DATA_DIR / 'users' / name}.")
            return
    else:
        sys.exit(__doc__)
    print("Done.")

if __name__ == "__main__":
    main(sys.argv[1:])
