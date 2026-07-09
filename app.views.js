/* ---------- app.views.js ---------- */
'use strict';
const Views = {};
/* 修正: routes配線（app.config.jsのroutes:Views）がファイルをまたいだ参照であるため、
   Actions/esc等と同様にwindow直下にも明示的に公開し、参照経路を安全にする（予防的対応） */
window.Views = Views;

/* ===== [V:util] ここから ===== */
/* Date <-> <input type="datetime-local"> 用のローカル日時文字列変換 */
/* 修正: function宣言（トップレベルスコープ）はファイルをまたいで共有されず、
   app.actions.jsのモーダル生成処理から参照すると「_toDatetimeLocalString is not defined」になるため、
   window直下に明示的に公開する */
function _toDatetimeLocalString(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
window._toDatetimeLocalString = _toDatetimeLocalString;

/* 修正: <input type="datetime-local">の値（例: "2026-07-13T10:30"）を
   そのまま `new Date(value)` に渡すと、端末やブラウザエンジンによって
   タイムゾーン指定なしの日時文字列をUTCとして解釈するケースがあり、
   日本時間との差である9時間のズレが発生する致命的な罠になっていた。
   年月日時分の各値を数値として個別に取り出し、Dateの複数引数コンストラクタ
   （new Date(year, month, day, hour, minute, second)）に渡す方式は
   常に「ローカル時刻」として一意に解釈されるため、環境差によるズレが起きない。 */
function _parseLocalDatetimeInput(value) {
  if (typeof value !== 'string') return null;
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s] = m;
  const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), s ? Number(s) : 0, 0);
  return isNaN(date.getTime()) ? null : date;
}
window._parseLocalDatetimeInput = _parseLocalDatetimeInput;

/* datetime-local入力値 → ISO文字列（UTC保存用）への変換をこの1関数に集約する。
   不正/空値の場合は呼び出し元が指定したfallbackISOをそのまま返す（既存値を壊さない）。
   ※ 保存済みのISO文字列（末尾Z付き）を画面表示用に戻す方向（new Date(isoString)）は
   タイムゾーン指定が明示されているため、どの環境でも一意にUTCとして解釈される。
   ズレが起きるのは「タイムゾーン指定のないdatetime-local値→Date」の方向のみであり、
   この関数と_toDatetimeLocalStringの組み合わせで両方向とも安全になる。 */
function _localDatetimeInputToISO(value, fallbackISO) {
  const date = _parseLocalDatetimeInput(value);
  return date ? date.toISOString() : fallbackISO;
}
window._localDatetimeInputToISO = _localDatetimeInputToISO;

/* 修正: 投稿編集時、datetime-local入力（秒・ミリ秒を持たない）から変換したISO文字列と、
   保存済みのISO文字列（秒・ミリ秒を含む）を単純な文字列比較（!==）すると、
   ユーザーが日時を全く変更していなくても「差分あり」と誤判定され、
   保存のたびに同じ日時の変更履歴が無限に積み上がるバグの原因になっていた。
   getTime()は環境やタイムゾーンに左右されないUTCエポックミリ秒であるため、
   これを60000（1分=60000ms）で切り捨てて比較することで、
   「秒・ミリ秒の差を無視し、分単位で本当に変わったかどうか」だけを安全に判定できる。
   ※ 不正な日時（NaN）が渡された場合は「変更なし」ではなく明示的にfalseを返し、
     呼び出し側の意図しない履歴スキップを防ぐ。 */
function _isSameMinute(isoA, isoB) {
  const a = new Date(isoA);
  const b = new Date(isoB);
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return false;
  const toMinuteUnit = (ms) => Math.floor(ms / 60000);
  return toMinuteUnit(a.getTime()) === toMinuteUnit(b.getTime());
}
window._isSameMinute = _isSameMinute;
/* ===== [V:util] ここまで ===== */

/* ===== [V:home] ここから ===== */
/* ホーム画面：X/note切替タブ・次の記録日・主要統計・記録ボタン */
/* 修正: let（トップレベルスコープ）はファイルをまたいで共有されず、
   app.actions.jsのplatform-switchから代入すると「_homePlatform is not defined」（ReferenceError）になるため、
   window直下に明示的に公開する */
window._homePlatform = window._homePlatform ?? 'X';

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
  const platform = window._homePlatform;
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
      <div class="setting-label" style="font-size:13px;opacity:0.7;margin-bottom:6px;">次の記録日</div>
      <div class="setting-desc" style="font-size:22px;font-weight:700;margin-bottom:14px;">${window.esc(_nextRecordDateLabel())}</div>
      <select id="nextRecordDaySelect" class="form-select" style="width:100%;" onchange="window.Actions['next-record-day-change'](this)">${dayOptions}</select>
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
/* 投稿一覧画面：過去の投稿をリスト表示、タップで内容編集・反応記録の入力・削除 */
function _renderPostItem(post) {
  const reaction = state.get('reactions').find((r) => r.postId === post.id);
  const sub = reaction
    ? `表示${reaction.views} / いいね${reaction.likes} / 保存${reaction.saves}`
    : '反応未記録';
  const editedMark = (post.postedAtHistory && post.postedAtHistory.length > 0) ? ' ✎編集済' : '';
  const dateLabel = DateUtil.format(post.postedAt || post.createdAt, 'YYYY-MM-DD (ddd) HH:mm');
  return `
    <div class="list-item selectable" data-action="post-open" data-id="${post.id}">
      <div class="list-item-body">
        <div class="list-item-title">${window.esc(post.content.slice(0, 40))}</div>
        <div class="list-item-sub">${window.esc(dateLabel)}${window.esc(editedMark)} ・ ${window.esc(sub)}</div>
      </div>
      <div class="list-item-end">
        <span class="badge ${post.platform === 'X' ? 'badge-accent' : ''}">${window.esc(post.platform)}</span>
      </div>
    </div>
  `;
}

Views['/posts'] = () => {
  const posts = [...state.get('posts')].sort(
    (a, b) => new Date(b.postedAt || b.createdAt) - new Date(a.postedAt || a.createdAt)
  );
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
/* 投稿入力画面：プラットフォーム選択＋投稿日時＋内容入力、AutoSave付きフォーム */
Views['/input'] = () => {
  requestAnimationFrame(() => {
    const form = document.getElementById('postInputForm');
    if (form) AutoSave.bind(form, 'input-draft');
  });

  const nowLocal = window._toDatetimeLocalString(new Date());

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
        <label class="form-label">投稿した日時</label>
        <input type="datetime-local" name="postedAt" class="form-input" value="${nowLocal}">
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
    <div class="section-title">${window.esc(label)}</div>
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
