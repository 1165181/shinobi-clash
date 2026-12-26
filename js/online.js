/* 忍界对决 · 联机客户端
 * 与零依赖服务器 server.js 通过 WebSocket 通信：
 * 房间创建 / 加入、输入帧转发、再战协商与断线通知。
 */
(function () {
  'use strict';

  class OnlineClient {
    constructor(game) {
      this.game = game;
      this.ws = null;
      this.connected = false;
      this.connecting = false;
      this.role = null;       // 'host' = P1 苍岚，'guest' = P2 绯焰
      this.code = null;
      this.inMatch = false;
      this.closedByUser = false;
      this.latency = 0;
      this._connectPromise = null;
      this._pingTimer = null;
    }

    get supported() {
      return location.protocol === 'http:' || location.protocol === 'https:';
    }

    get socketUrl() {
      const proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
      return proto + location.host + '/ws';
    }

    connect() {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
      if (this._connectPromise) return this._connectPromise;
      if (!this.supported) {
        return Promise.reject(new Error('联机功能需要通过服务器地址打开：本机请双击 play.bat，线上请使用公网游戏网址'));
      }
      this.closedByUser = false;
      this.connecting = true;
      this._connectPromise = new Promise((resolve, reject) => {
        let settled = false;
        let ws;
        try {
          ws = new WebSocket(this.socketUrl);
        } catch (err) {
          this.connecting = false;
          this._connectPromise = null;
          reject(new Error('无法创建联机连接'));
          return;
        }
        this.ws = ws;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            this.connecting = false;
            this._connectPromise = null;
            try { ws.close(); } catch (e) {}
            reject(new Error(this._localHint('连接联机服务器超时，请检查网络后重试')));
          }
        }, 5000);
        ws.onopen = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          this.connected = true;
          this.connecting = false;
          this._connectPromise = null;
          this._startPing();
          this.game.onNetOpen();
          resolve();
        };
        ws.onmessage = (ev) => {
          let msg;
          try { msg = JSON.parse(ev.data); } catch (err) { return; }
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'pong') {
            this.latency = Math.max(0, Math.round(performance.now() - msg.t));
            return;
          }
          this.game.onNetMessage(msg);
        };
        ws.onerror = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            this.connecting = false;
            this._connectPromise = null;
            reject(new Error(this._localHint('无法连接联机服务器，请检查网络后重试')));
          }
        };
        ws.onclose = () => {
          const wasConnected = this.connected;
          this._stopPing();
          this.connected = false;
          this.connecting = false;
          this._connectPromise = null;
          this.ws = null;
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(new Error(this._localHint('无法连接联机服务器，请检查网络后重试')));
          }
          this.game.onNetClose(wasConnected, this.closedByUser);
        };
      });
      return this._connectPromise;
    }

    _localHint(message) {
      const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname === '[::1]';
      return local ? message + '；本机请确认已双击 play.bat 并保留服务器窗口' : message;
    }

    _startPing() {
      this._stopPing();
      this._pingTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) this.send({ type: 'ping', t: performance.now() });
      }, 2500);
    }

    _stopPing() {
      if (this._pingTimer) clearInterval(this._pingTimer);
      this._pingTimer = null;
    }

    send(obj) {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
      try {
        this.ws.send(JSON.stringify(obj));
        return true;
      } catch (err) {
        return false;
      }
    }

    /** 主动离开当前房间；可选择保留与服务器的连接（例如大厅出错重试）。 */
    leave(closeSocket) {
      if (this.role) this.send({ type: 'leave' });
      this.role = null;
      this.code = null;
      this.inMatch = false;
      if (closeSocket !== false) this.close();
    }

    close() {
      this.role = null;
      this.code = null;
      this.inMatch = false;
      this._stopPing();
      if (this.ws) {
        this.closedByUser = true;
        try { this.ws.close(); } catch (err) {}
      }
      this.ws = null;
      this.connected = false;
      this.connecting = false;
      this._connectPromise = null;
    }
  }

  window.ShinobiOnline = OnlineClient;
})();
