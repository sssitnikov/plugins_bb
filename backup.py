"""Copy bundled plugin packages from the local BB installation."""
import datetime
import json
from pathlib import Path
import shutil
import subprocess


def main():
    plugins = json.loads(subprocess.check_output(["bb", "plugin", "list", "--json"]))["plugins"]
    destination = Path.home() / ("bb-backup-" + datetime.datetime.now().strftime("%Y%m%d-%H%M%S"))
    destination.mkdir(mode=0o700)
    for plugin in plugins:
        source = Path(plugin["rootDir"]).resolve()
        if source.parent.name != "builtin-plugins":
            continue
        name = plugin["id"]
        if not name or Path(name).name != name or name in (".", ".."):
            raise ValueError("Invalid plugin ID")
        shutil.copytree(source, destination / name, symlinks=True)
    print(destination)


if __name__ == "__main__":
    main()
