/* ---------- app.config.js ---------- */
'use strict';
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const APP_CONFIG = {
  /* ===== [C:meta] ここから ===== */
  appName: 'X-Note',
  version: 'v1.0.0',
  dbName: 'x-note-db',
  /* ===== [C:meta] ここまで ===== */

  /* ===== [C:schema] ここから ===== */
  /* ▼スキーマ表（データ構造はここだけが正）
   * posts     : Array<{ id:string, platform:'X'|'note', content:string, createdAt:string(ISO) }>
   * reactions : Array<{ id:string, postId:string, views:number, likes:number, saves:number, clicks:number, sales:number, createdAt:string(ISO) }>
   * nextRecordDay : string ('0'〜'6' … 0:日曜〜6:土曜)
   */
  schemaVersion: 1,
  migrations: {},
  initialState: {
    posts: [],
    reactions: [],
    nextRecordDay: '0'
  },
  validateImport: (data) => {
    if (typeof data !== 'object' || data === null) return 'データ形式が不正です';
    if ('posts' in data && !Array.isArray(data.posts)) return 'postsの形式が不正です';
    if ('reactions' in data && !Array.isArray(data.reactions)) return 'reactionsの形式が不正です';
    if ('nextRecordDay' in data && typeof data.nextRecordDay !== 'string') return 'nextRecordDayの形式が不正です';
    return true;
  },
  /* ===== [C:schema] ここまで ===== */

  /* ---- 固定配線（改変禁止） ---- */
  routes: Views,
  onAction: (action, el, e) => { const fn = Actions[action]; if (fn) fn(el, e); },

  /* ===== [C:nav] ここから ===== */
  /* ボトムナビ：ホーム / 一覧 / 分析 / 設定（4タブ構成） */
  bottomNav: [
    { path: '/', icon: '🏠', label: 'ホーム' },
    { path: '/posts', icon: '📋', label: '一覧' },
    { path: '/analysis', icon: '📊', label: '分析' },
    { path: '/settings', icon: '⚙️', label: '設定' }
  ],
  /* ===== [C:nav] ここまで ===== */

  /* ===== [C:ready] ここから ===== */
  onReady: () => { /* 起動時に1回だけ行う処理は特になし */ }
  /* ===== [C:ready] ここまで ===== */
};

App.start(APP_CONFIG);
