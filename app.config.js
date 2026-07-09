/* ---------- app.config.js ---------- */
'use strict';
/* 修正: const（トップレベルスコープ）はファイルをまたいで共有されず、
   app.views.js / app.actions.js から参照すると「esc is not defined」になるため、
   window直下に明示的に公開し、全ファイルから安全に参照できるようにする */
window.esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const esc = window.esc;

const APP_CONFIG = {
  /* ===== [C:meta] ここから ===== */
  appName: 'X-Note',
  version: 'v1.3.0',
  dbName: 'x-note-db',
  /* ===== [C:meta] ここまで ===== */

  /* ===== [C:schema] ここから ===== */
  /* ▼スキーマ表（データ構造はここだけが正）
   * posts     : Array<{
   *   id:string,
   *   platform:'X'|'note',
   *   content:string,
   *   createdAt:string(ISO),        … レコード作成時刻（システム記録・不変）
   *   postedAt:string(ISO),         … 実際に投稿した日時（ユーザー入力・編集可）
   *   postedAtHistory:Array<{ postedAt:string(ISO), changedAt:string(ISO) }>, … postedAtの変更履歴
   *   updatedAt:string(ISO)         … 内容/日時を最後に編集した時刻
   * }>
   * reactions : Array<{ id:string, postId:string, views:number, likes:number, saves:number, clicks:number, sales:number, createdAt:string(ISO) }>
   * nextRecordDay : string ('0'〜'6' … 0:日曜〜6:土曜)
   */
  schemaVersion: 2,
  migrations: {
    /* v1 → v2 : posts に postedAt / postedAtHistory / updatedAt を補完 */
    2: (data) => {
      const posts = Array.isArray(data.posts) ? data.posts : [];
      return {
        ...data,
        posts: posts.map((p) => ({
          ...p,
          postedAt: p.postedAt ?? p.createdAt,
          postedAtHistory: Array.isArray(p.postedAtHistory) ? p.postedAtHistory : [],
          updatedAt: p.updatedAt ?? p.createdAt
        }))
      };
    }
  },
  initialState: {
    posts: [],
    reactions: [],
    nextRecordDay: '0'
  },
  validateImport: (data) => {
    if (typeof data !== 'object' || data === null) return 'データ形式が不正です';
    if ('posts' in data) {
      if (!Array.isArray(data.posts)) return 'postsの形式が不正です';
      for (const p of data.posts) {
        if (typeof p !== 'object' || p === null) return 'postsの要素の形式が不正です';
        if (typeof p.content !== 'string') return 'posts.contentの形式が不正です';
        if ('postedAt' in p && typeof p.postedAt !== 'string') return 'posts.postedAtの形式が不正です';
        if ('postedAtHistory' in p && !Array.isArray(p.postedAtHistory)) return 'posts.postedAtHistoryの形式が不正です';
      }
    }
    if ('reactions' in data && !Array.isArray(data.reactions)) return 'reactionsの形式が不正です';
    if ('nextRecordDay' in data && typeof data.nextRecordDay !== 'string') return 'nextRecordDayの形式が不正です';
    return true;
  },
  /* ===== [C:schema] ここまで ===== */

  /* ---- 固定配線（改変禁止） ---- */
  /* 修正: routes:Views / onAction内のActionsが、ファイルをまたいだ裸のトップレベル参照になっており、
     app.actions.js側で window.Actions として公開している実体と食い違い、
     ボトムナビ切替やボタンタップ（記録する等）のたびに「Actions is not defined」で
     処理が強制終了しアプリがフリーズしていた。
     window.Views / window.Actions を明示的に参照する形に統一し、安全に連携させる。 */
  routes: window.Views,
  onAction: (action, el, e) => { const fn = window.Actions[action]; if (fn) fn(el, e); },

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
