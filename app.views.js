/* ---------- app.views.js ---------- */
'use strict';
const Views = {};

/* ===== [V:home] ここから ===== */
/* ホーム画面：X/note切替タブ・次の記録日・主要統計・記録ボタン */
let _homePlatform = 'X';

function _computeStats(platform) {
  const posts = state.get('posts').filter((p) => p.platform === platform);
  const postIds = new Set(posts.map((p) => p.id));
  const reactions = state.get('reactions').filter((r) => postIds.has(r.postId));
  const sum = (key) => reactions.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
  const views = sum('views');
  const likes = sum('likes');
  const saves = sum('saves');
  const clicks = sum('clicks');
  const sales = sum('sales');
  const rate = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
  return {
    postCount: posts.length,
    views,
    likes,
    saves,
    clicks,
    sales,
    reactionRate: rate(likes, views),
    saveRate: rate(saves, views),
    conversionRate: rate(sales, clicks)
  };
}

function _nextRecordDateLabel() {
  const target = Number(state.get('nextRecordDay'));
  const today = new Date();
  const todayDay = today.getDay();
  if (todayDay === target) return '今日';
  const diff = (target - todayDay + 7) % 7;
  const next = DateUtil.addDays(today, diff);
  return DateUtil.format(next, 'YYYY-MM-DD (ddd)');
}

Views['/'] = () => {
  const platform = _homePlatform;
  const stats = _computeStats(platform);
  const dayLabels = ['日', '月', '火', '水', '木', '金', '土'];
  const dayOptions = dayLabels
    .map((d, i) => `<option value="${i}" ${String(i) === state.get('nextRecordDay') ? 'selected' : ''}>${d}曜日</option>`)
    .join('');

  return `
    <div class="x-tab-group">
      <button class="btn ${platform === 'X' ? 'btn-primary' : ''}" data-action="platform-switch" data-platform="X">X</button>
      <button class="btn ${platform === 'note' ? 'btn-primary' : ''}" data-action="platform-switch" data-platform="note">note</button>
    </div>

    <div class="card">
      <div class="setting-row">
        <div class="setting-body">
          <div class="setting-label">次の記録日</div>
          <div class="setting-desc">${esc(_nextRecordDateLabel())}</div>
        </div>
        <select id="nextRecordDaySelect" class="form-select" onchange="Actions['next-record-day-change'](this)">${dayOptions}</select>
      </div>
    </div>

    <div class="grid grid-3">
      <div class="stat-card">
        <div class="stat-label">投稿数</div>
        <div class="stat-value">${stats.postCount}</div>
        <div class="stat-unit">件</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">反応率</div>
        <div class="stat-value">${stats.reactionRate}</div>
        <div class="stat-unit">%</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">保存率</div>
        <div class="stat-value">${stats.saveRate}</div>
        <div class="stat-unit">%</div>
      </div>
    </div>

    <button class="btn btn-primary btn-block" data-nav="/input">記録する</button>
  `;
};
/* ===== [V:home] ここまで ===== */

/* ===== [V:posts] ここから ===== */
/* 投稿一覧画面：過去の投稿をリスト表示、タップで反応記録の入力・編集・削除 */
function _renderPostItem(post) {
  const reaction = state.get('reactions').find((r) => r.postId === post.id);
  const sub = reaction
    ? `表示${reaction.views} / いいね${reaction.likes} / 保存${reaction.saves}`
    : '反応未記録';
  return `
    <div class="list-item selectable" data-action="post-open" data-id="${post.id}">
      <div class="list-item-body">
        <div class="list-item-title">${esc(post.content.slice(0, 40))}</div>
        <div class="list-item-sub">${esc(DateUtil.format(post.createdAt, 'YYYY-MM-DD (ddd) HH:mm'))} ・ ${esc(sub)}</div>
      </div>
      <div class="list-item-end">
        <span class="badge ${post.platform === 'X' ? 'badge-accent' : ''}">${esc(post.platform)}</span>
      </div>
    </div>
  `;
}

Views['/posts'] = () => {
  const posts = [...state.get('posts')].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (posts.length === 0) {
    return `
      <div class="list-empty">
        <div class="list-empty-icon">📝</div>
        <div class="empty">まだ投稿がありません</div>
      </div>
    `;
  }
  return `<div class="list">${posts.map(_renderPostItem).join('')}</div>`;
};
/* ===== [V:posts] ここまで ===== */

/* ===== [V:input] ここから ===== */
/* 投稿入力画面：プラットフォーム選択＋内容入力、AutoSave付きフォーム */
Views['/input'] = () => {
  requestAnimationFrame(() => {
    const form = document.getElementById('postInputForm');
    if (form) AutoSave.bind(form, 'input-draft');
  });

  return `
    <form id="postInputForm" class="card">
      <div class="form-group">
        <label class="form-label">プラットフォーム</label>
        <select name="platform" class="form-select">
          <option value="X">X</option>
          <option value="note">note</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">投稿内容</label>
        <textarea name="content" class="form-textarea" rows="6" placeholder="投稿の内容を入力"></textarea>
        <div class="form-error" id="contentError"></div>
      </div>
      <button type="button" class="btn btn-primary btn-block" data-action="post-add">保存</button>
    </form>
  `;
};
/* ===== [V:input] ここまで ===== */

/* ===== [V:analysis] ここから ===== */
/* 分析画面：プラットフォーム別に反応率・保存率・販売転換率を自動計算して表示 */
function _renderPlatformStats(label, stats) {
  return `
    <div class="section-title">${esc(label)}</div>
    <div class="grid grid-3">
      <div class="stat-card">
        <div class="stat-label">反応率</div>
        <div class="stat-value">${stats.reactionRate}</div>
        <div class="stat-unit">%</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">保存率</div>
        <div class="stat-value">${stats.saveRate}</div>
        <div class="stat-unit">%</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">転換率</div>
        <div class="stat-value">${stats.conversionRate}</div>
        <div class="stat-unit">%</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">表示</div>
        <div class="stat-value">${stats.views}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">クリック</div>
        <div class="stat-value">${stats.clicks}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">購入</div>
        <div class="stat-value">${stats.sales}</div>
      </div>
    </div>
  `;
}

Views['/analysis'] = () => {
  const xStats = _computeStats('X');
  const noteStats = _computeStats('note');
  return `
    ${_renderPlatformStats('X', xStats)}
    ${_renderPlatformStats('note', noteStats)}
  `;
};
/* ===== [V:analysis] ここまで ===== */
