#!/usr/bin/env python3
"""Create and manage MattisMat accounts. Run on the server, without sudo.

  manage_users.py add NAME [--adopt-existing]
  manage_users.py set-pin NAME
  manage_users.py unlock NAME
  manage_users.py remove NAME
  manage_users.py list
"""
import getpass, secrets, sys
import auth

def ask_pin():
    pin = getpass.getpass("PIN (4 to 8 digits): ")
    if not (pin.isascii() and pin.isdigit() and 4 <= len(pin) <= 8):
        sys.exit("The PIN must be 4 to 8 digits.")
    if auth.weak_pin(pin):
        sys.exit("That PIN is too easy to guess. Pick another.")
    if getpass.getpass("Repeat PIN: ") != pin:
        sys.exit("The PINs did not match.")
    return pin

def unlock(name):
    attempts = auth.read("attempts.json", {})
    attempts.pop(name, None)
    attempts.pop("*", None)
    auth.write(auth.DATA_DIR / "attempts.json", attempts)

def save_user(name, pin, owner):
    users = auth.read("users.json", {})
    salt = secrets.token_hex(16)  # a new salt also logs the user out everywhere
    users[name] = {"salt": salt, "hash": auth.hash_pin(pin, salt), "owner": owner}
    auth.write(auth.DATA_DIR / "users.json", users)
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

def main(args):
    users = auth.read("users.json", {})
    if args == ["list"]:
        attempts = auth.read("attempts.json", {})
        for name in sorted(users):
            fails = attempts.get(name, {}).get("fails", 0)
            print(name, "(locked)" if fails >= auth.HARD_LOCK else f"({fails} failed logins)" if fails else "")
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
            del users[name]
            auth.write(auth.DATA_DIR / "users.json", users)
            print(f"Removed. Their food data is kept in {auth.DATA_DIR / 'users' / name}.")
            return
    else:
        sys.exit(__doc__)
    print("Done.")

if __name__ == "__main__":
    main(sys.argv[1:])
