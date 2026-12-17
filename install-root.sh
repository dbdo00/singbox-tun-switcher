#!/bin/bash
set -euo pipefail
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# root-side: controller script + sudoers
install -o root -g root -m 755 "$SRC/singbox-tun" /usr/local/sbin/singbox-tun

TARGET_USER="${SUDO_USER:-$USER}"
cat > /tmp/singbox-tun.sudoers <<SUDO
${TARGET_USER} ALL=(root) NOPASSWD: /usr/local/sbin/singbox-tun status, /usr/local/sbin/singbox-tun toggle, /usr/local/sbin/singbox-tun outbound vless, /usr/local/sbin/singbox-tun outbound queqiao
SUDO
visudo -cf /tmp/singbox-tun.sudoers
install -o root -g root -m 440 /tmp/singbox-tun.sudoers /etc/sudoers.d/singbox-tun
rm -f /tmp/singbox-tun.sudoers

# lock down config dir (config may contain credentials)
chmod 700 /etc/sing-box
chmod 600 /etc/sing-box/config.json 2>/dev/null || true

# user-side: GUI + Cinnamon applet for the invoking user
TARGET_USER="${SUDO_USER:-$USER}"
TARGET_HOME="$(getent passwd "$TARGET_USER" | cut -d: -f6)"
if [ -n "$TARGET_HOME" ] && [ -d "$TARGET_HOME" ]; then
  install -o "$TARGET_USER" -g "$TARGET_USER" -m 755 -D "$SRC/singbox-tun-gui.py" "$TARGET_HOME/.local/bin/singbox-tun-gui"
  install -o "$TARGET_USER" -g "$TARGET_USER" -m 755 -d "$TARGET_HOME/.local/share/cinnamon/applets/singbox-tun@local"
  install -o "$TARGET_USER" -g "$TARGET_USER" -m 644 "$SRC/singbox-tun@local/metadata.json" "$TARGET_HOME/.local/share/cinnamon/applets/singbox-tun@local/metadata.json"
  install -o "$TARGET_USER" -g "$TARGET_USER" -m 644 "$SRC/singbox-tun@local/applet.js" "$TARGET_HOME/.local/share/cinnamon/applets/singbox-tun@local/applet.js"
  echo "Installed user files for $TARGET_USER"
fi

echo "Installed. Add the 'sing-box TUN' applet in Cinnamon, or run: singbox-tun-gui"
