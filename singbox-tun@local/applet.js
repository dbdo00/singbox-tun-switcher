const Applet = imports.ui.applet;
const PopupMenu = imports.ui.popupMenu;
const St = imports.gi.St;
const GLib = imports.gi.GLib;
const Gio = imports.gi.Gio;
const Mainloop = imports.mainloop;
const Main = imports.ui.main;

const CMD = ["/usr/bin/sudo", "-n", "/usr/local/sbin/singbox-tun"];

function SingboxTunApplet(metadata, orientation, panelHeight, instanceId) {
  this._init(metadata, orientation, panelHeight, instanceId);
}

SingboxTunApplet.prototype = {
  __proto__: Applet.IconApplet.prototype,

  _init: function (metadata, orientation, panelHeight, instanceId) {
    Applet.IconApplet.prototype._init.call(this, orientation, panelHeight, instanceId);
    this.metadata = metadata;
    this._busy = false;
    this._mode = "unknown";
    this._outbound = "unknown";

    this.menuManager = new PopupMenu.PopupMenuManager(this);
    this.menu = new Applet.AppletPopupMenu(this, orientation);
    this.menuManager.addMenu(this.menu);

    this._buildMenu();
    this._setState("unknown", "unknown");
    this._refresh(false);
    this._timer = Mainloop.timeout_add_seconds(10, () => {
      this._refresh(false);
      return GLib.SOURCE_CONTINUE;
    });
  },

  _buildMenu: function () {
    this.menu.removeAll();
    this._statusItem = new PopupMenu.PopupMenuItem("状态：读取中…", { reactive: false });
    this.menu.addMenuItem(this._statusItem);
    this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

    this._toggleItem = new PopupMenu.PopupMenuItem("切换 TUN / 代理");
    this._toggleItem.connect("activate", () => this._run(["toggle"], true));
    this.menu.addMenuItem(this._toggleItem);

    this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
    this.menu.addMenuItem(new PopupMenu.PopupMenuItem("出口（outbound）", { reactive: false }));

    this._vlessItem = new PopupMenu.PopupMenuItem("vless (proxy)");
    this._vlessItem.connect("activate", () => this._run(["outbound", "vless"], true));
    this.menu.addMenuItem(this._vlessItem);

    this._queqiaoItem = new PopupMenu.PopupMenuItem("queqiao (127.0.0.1:12080)");
    this._queqiaoItem.connect("activate", () => this._run(["outbound", "queqiao"], true));
    this.menu.addMenuItem(this._queqiaoItem);

    this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
    let refresh = new PopupMenu.PopupMenuItem("刷新状态");
    refresh.connect("activate", () => this._refresh(true));
    this.menu.addMenuItem(refresh);
  },

  on_applet_clicked: function () {
    this.menu.toggle();
  },

  on_applet_removed_from_panel: function () {
    if (this._timer) {
      Mainloop.source_remove(this._timer);
      this._timer = null;
    }
  },

  _setState: function (mode, outbound, hint) {
    this._mode = mode;
    this._outbound = outbound;

    if (mode === "tun") {
      this.set_applet_icon_symbolic_name("network-vpn-symbolic");
      this.set_applet_tooltip("sing-box: TUN 开启 / 出口 " + outbound);
    } else if (mode === "proxy") {
      this.set_applet_icon_symbolic_name("network-transmit-receive-symbolic");
      this.set_applet_tooltip("sing-box: 代理模式 / 出口 " + outbound);
    } else if (mode === "busy") {
      this.set_applet_icon_symbolic_name("emblem-synchronizing-symbolic");
      this.set_applet_tooltip("sing-box: 切换中…");
    } else {
      this.set_applet_icon_symbolic_name("dialog-warning-symbolic");
      this.set_applet_tooltip("sing-box: 状态未知" + (hint ? "\n" + hint : ""));
    }

    let modeText = mode === "tun" ? "TUN 开启" : (mode === "proxy" ? "代理模式 (10808/10809)" : (mode === "busy" ? "切换中…" : "未知"));
    let outText = outbound === "vless" ? "vless (proxy)" : (outbound === "queqiao" ? "queqiao" : outbound);
    this._statusItem.label.text = "状态：" + modeText + " | 出口：" + outText;

    this._vlessItem.setShowDot(outbound === "vless");
    this._queqiaoItem.setShowDot(outbound === "queqiao");

    let canAct = !this._busy;
    this._toggleItem.setSensitive(canAct);
    this._vlessItem.setSensitive(canAct);
    this._queqiaoItem.setSensitive(canAct);
  },

  _parseStatus: function (text) {
    // format: mode=tun outbound=vless
    let m = text.match(/\bmode=(tun|proxy)\b/);
    let o = text.match(/\boutbound=(vless|queqiao|unknown)\b/);
    if (!m) return null;
    return { mode: m[1], outbound: o ? o[1] : "unknown" };
  },

  _refresh: function (notifyOnError) {
    if (this._busy) return;
    this._run(["status"], notifyOnError);
  },

  _run: function (args, notifyOnError) {
    this._busy = true;
    if (args[0] === "toggle" || args[0] === "outbound") this._setState("busy", this._outbound);
    try {
      let proc = Gio.Subprocess.new(
        CMD.concat(args),
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
      );
      proc.communicate_utf8_async(null, null, (p, res) => {
        let out = "";
        let ok = false;
        let parsed = null;
        try {
          let [, stdout] = p.communicate_utf8_finish(res);
          out = (stdout || "").trim();
          parsed = this._parseStatus(out);
          ok = p.get_successful() && parsed !== null;
        } catch (e) {
          ok = false;
        }
        this._busy = false;
        if (ok) {
          this._setState(parsed.mode, parsed.outbound);
          if (args[0] === "toggle") {
            Main.notify("sing-box", parsed.mode === "tun" ? "已开启 TUN" : "已切换到代理模式 (10808/10809)");
          } else if (args[0] === "outbound") {
            Main.notify("sing-box", "出口已切换为 " + parsed.outbound);
          }
        } else {
          this._setState("unknown", "unknown", "执行失败或未安装 root 脚本/sudoers");
          if (notifyOnError) Main.notify("sing-box", "操作失败（不显示配置详情）");
        }
      });
    } catch (e) {
      this._busy = false;
      this._setState("unknown", "unknown", "执行失败");
      if (notifyOnError) Main.notify("sing-box", "操作失败（不显示配置详情）");
    }
  }
};

function main(metadata, orientation, panelHeight, instanceId) {
  return new SingboxTunApplet(metadata, orientation, panelHeight, instanceId);
}
