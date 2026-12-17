# singbox-tun-switcher

Cinnamon 小程序 + 小 GUI，用于一键切换 sing-box 的 TUN/代理模式，并在两个出口（`vless` / `queqiao`）之间切换。

## 功能

- 切换模式：`TUN` <-> 代理（socks `127.0.0.1:10808` / http `127.0.0.1:10809`）
- 切换出口：`vless`（`route.final=proxy`）/ `queqiao`（`route.final=queqiao`，socks5 `127.0.0.1:10857`）
- 只改 `/etc/sing-box/config.json` 的入站与 TUN 相关路由字段（`auto_detect_interface`、`sniff` 规则）和 `route.final`；**不改 outbounds/DNS/凭据/rule_set**
- 切到 TUN 时保留 socks/http 入站；切回代理时只移除 tun 入站

## 适用前提

- 系统：Linux + systemd + Cinnamon（applet）；GUI 只需 Python3 + tkinter
- sing-box 已作为 systemd 服务运行：`sing-box.service`
- 配置文件：`/etc/sing-box/config.json`
- 现有 outbounds 中 vless 的 tag 为 `proxy`；选择 `queqiao` 时若不存在该 outbound 会按固定模板补上

## 安装

```bash
git clone https://github.com/dbdo00/singbox-tun-switcher.git
cd singbox-tun-switcher
sudo bash ./install-root.sh
```

安装后：
- Cinnamon：右键面板 → Applets → 启用 “sing-box TUN”（或重启 Cinnamon 后启用）
- 也可直接运行：`~/.local/bin/singbox-tun-gui`

## 免密/安全

`install-root.sh` 会写入 `/etc/sudoers.d/singbox-tun`，仅允许执行安装的用户（`$SUDO_USER`）免密执行这 4 条固定命令：

```text
/usr/local/sbin/singbox-tun status
/usr/local/sbin/singbox-tun toggle
/usr/local/sbin/singbox-tun outbound vless
/usr/local/sbin/singbox-tun outbound queqiao
```

GUI/applet 只调用上述命令，不读取配置文件。脚本只输出 `mode=... outbound=...` 或 `error`，错误细节写入 `/var/log/singbox-tun.log`（root）。

> 注意：若用户本身有 sudo 权限，仍可通过密码 sudo 读取 `/etc/sing-box/config.json`；本项目限制的是“这个一键入口”不能读配置。

## 文件

- `singbox-tun`：root 控制脚本（安装到 `/usr/local/sbin/singbox-tun`）
- `install-root.sh`：安装脚本
- `singbox-tun@local/`：Cinnamon applet
- `singbox-tun-gui.py`：tkinter GUI

## 卸载

```bash
sudo rm -f /usr/local/sbin/singbox-tun /etc/sudoers.d/singbox-tun
rm -rf ~/.local/share/cinnamon/applets/singbox-tun@local ~/.local/bin/singbox-tun-gui
```
