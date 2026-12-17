#!/usr/bin/python3
import subprocess
import tkinter as tk
from tkinter import font as tkfont

CMD = ["/usr/bin/sudo", "-n", "/usr/local/sbin/singbox-tun"]


def run_action(args):
    try:
        p = subprocess.run(
            CMD + args,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=60,
        )
    except Exception:
        return None
    out = (p.stdout or "").strip()
    if p.returncode != 0:
        return None
    # parse mode=... outbound=...
    mode = None
    outbound = None
    for part in out.split():
        if part.startswith("mode="):
            mode = part.split("=", 1)[1]
        if part.startswith("outbound="):
            outbound = part.split("=", 1)[1]
    if mode in ("tun", "proxy"):
        return {"mode": mode, "outbound": outbound or "unknown"}
    # backward compat
    if out in ("tun", "proxy"):
        return {"mode": out, "outbound": "unknown"}
    return None


class App:
    def __init__(self, root):
        self.root = root
        root.title("sing-box")
        root.resizable(False, False)
        root.geometry("360x250")
        self.busy = False

        title_font = tkfont.Font(size=14, weight="bold")
        body_font = tkfont.Font(size=10)
        btn_font = tkfont.Font(size=11, weight="bold")

        self.status_label = tk.Label(root, text="正在读取状态…", font=title_font, pady=14)
        self.status_label.pack(fill="x")

        self.detail_label = tk.Label(root, text="", font=body_font, fg="#555555")
        self.detail_label.pack(fill="x")

        self.outbound_label = tk.Label(root, text="", font=body_font, fg="#333333", pady=6)
        self.outbound_label.pack(fill="x")

        self.btn = tk.Button(root, text="请稍候", font=btn_font, width=18, height=2, command=self.on_toggle)
        self.btn.pack(pady=8)

        ob_frame = tk.Frame(root)
        ob_frame.pack(pady=6)
        tk.Label(ob_frame, text="出口:", font=body_font).pack(side="left", padx=(0, 8))
        self.btn_vless = tk.Button(ob_frame, text="vless", width=10, command=lambda: self.on_outbound("vless"))
        self.btn_vless.pack(side="left", padx=4)
        self.btn_queqiao = tk.Button(ob_frame, text="queqiao", width=10, command=lambda: self.on_outbound("queqiao"))
        self.btn_queqiao.pack(side="left", padx=4)

        self.hint_label = tk.Label(root, text="", font=body_font, fg="#888888")
        self.hint_label.pack(fill="x", pady=(6, 8))

        root.after(100, self.refresh)
        root.bind("<FocusIn>", lambda _e: self.refresh_if_idle())
        root.protocol("WM_DELETE_WINDOW", root.destroy)

    def set_state(self, state, hint=""):
        self.hint_label.config(text=hint)
        mode = state["mode"] if state else "error"
        outbound = state.get("outbound", "unknown") if state else "unknown"

        if mode == "tun":
            self.status_label.config(text="TUN 已开启", fg="#1a7f37")
            self.detail_label.config(text="当前通过 tun0 接管流量")
            self.btn.config(text="切换到代理模式", state="normal")
        elif mode == "proxy":
            self.status_label.config(text="代理模式", fg="#0969da")
            self.detail_label.config(text="socks 127.0.0.1:10808 / http 127.0.0.1:10809")
            self.btn.config(text="开启 TUN", state="normal")
        else:
            self.status_label.config(text="状态未知", fg="#b54708")
            self.detail_label.config(text="无法切换或读取状态")
            self.btn.config(text="重试", state="normal")

        self.outbound_label.config(text=f"当前出口: {outbound}")
        normal = "normal" if mode in ("tun", "proxy") else "normal"
        self.btn_vless.config(state=normal, relief=("sunken" if outbound == "vless" else "raised"))
        self.btn_queqiao.config(state=normal, relief=("sunken" if outbound == "queqiao" else "raised"))

    def refresh_if_idle(self):
        if not self.busy:
            self.refresh()

    def refresh(self):
        if self.busy:
            return
        state = run_action(["status"])
        if state is None:
            self.set_state(None, hint="需要已安装的 root 脚本 / sudoers 规则")
        else:
            self.set_state(state)

    def _run_busy(self, args):
        if self.busy:
            return
        self.busy = True
        self.btn.config(state="disabled")
        self.btn_vless.config(state="disabled")
        self.btn_queqiao.config(state="disabled")
        self.hint_label.config(text="执行中…")
        self.root.update_idletasks()
        state = run_action(args)
        self.busy = False
        if state is None:
            # try refresh to show actual state
            refreshed = run_action(["status"])
            if refreshed is None:
                self.set_state(None, hint="操作失败；详情见 /var/log/singbox-tun.log（root）")
            else:
                self.set_state(refreshed, hint="操作失败；已刷新当前状态")
        else:
            self.set_state(state)

    def on_toggle(self):
        self._run_busy(["toggle"])

    def on_outbound(self, name):
        self._run_busy(["outbound", name])


def main():
    root = tk.Tk()
    root.update_idletasks()
    w, h = 360, 250
    x = (root.winfo_screenwidth() - w) // 2
    y = (root.winfo_screenheight() - h) // 3
    root.geometry(f"{w}x{h}+{x}+{y}")
    App(root)
    root.mainloop()


if __name__ == "__main__":
    main()
